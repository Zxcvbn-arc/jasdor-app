import test from "node:test";
import assert from "node:assert/strict";
import {
  applyMarkupToMenuList,
  applyMarkupToProductDetail,
  applyMarkupWithVoucherToMenuList,
  applyMarkupWithVoucherToProductDetail,
  calculateGatewayFeeEstimateBigInt,
  calculateSellPriceBigInt,
  calculateSellPriceIdr,
  doesMarkupCoverGatewayFee,
  estimateDiscountedCostIdr,
  parseConservativeVoucherName,
  validateMarkupPercent,
} from "../src/lib/pricing.ts";
import { calculateKopsuUnitPrice } from "../src/lib/kopsu.ts";

test("markup formula uses integer math and rounds UP to nearest Rp500", () => {
  assert.equal(calculateSellPriceIdr(20000, 0), 20000);
  assert.equal(calculateSellPriceIdr(20000, 15), 23000);
  assert.equal(calculateSellPriceIdr(20001, 0), 20500);
  assert.equal(calculateSellPriceIdr(17000, 15), 20000); // 19550 -> 20000
  assert.equal(calculateSellPriceIdr(15000, 15), 17500); // 17250 -> 17500
  assert.equal(calculateSellPriceIdr(10000, 500), 60000);
  assert.equal(calculateSellPriceBigInt(0n, 15), 0n);
});

test("markup with Kopsu variants, options, and quantity", () => {
  const item = {
    price: 20000,
    optionGroups: [
      {
        id: "ukuran",
        title: "Ukuran",
        type: "radio",
        choices: [
          { id: "regular", label: "Regular", priceDelta: 0 },
          { id: "large", label: "Large", priceDelta: 5000 },
        ],
      },
      {
        id: "topping",
        title: "Topping",
        type: "checkbox",
        choices: [{ id: "boba", label: "Boba", priceDelta: 3000 }],
      },
    ],
    variants: [
      { options: { ukuran: "regular" }, price: 20000 },
      { options: { ukuran: "large" }, price: 25000 },
    ],
  };

  const unitCost = calculateKopsuUnitPrice(item, {
    ukuran: ["large"],
    topping: ["boba"],
  });
  assert.equal(unitCost, 28000);

  const unitSell = calculateSellPriceIdr(unitCost, 15); // 28000 * 1.15 = 32200 -> 32500
  assert.equal(unitSell, 32500);
  assert.equal(unitSell * 3, 97500);
});

test("applyMarkupToMenuList and applyMarkupToProductDetail never leak cost price", () => {
  const rawMenu = {
    merchant: "kopken",
    outlet_id: "out_1",
    groups: [
      {
        name: "Kopi",
        products: [
          { id: "101", name: "Aren", price: 17000, image: null, sold_out: false, has_options: true },
        ],
      },
    ],
  };
  const transformedMenu = applyMarkupToMenuList(rawMenu, 15);
  assert.equal(transformedMenu.groups[0].products[0].price, 20000);
  assert.equal("cost" in transformedMenu.groups[0].products[0], false);

  const rawDetail = {
    merchant: "kopken",
    outlet_id: "out_1",
    id: "101",
    name: "Aren",
    price: 20000,
    image: null,
    sold_out: false,
    has_options: true,
    options: [
      {
        key: "ukuran",
        name: "Ukuran",
        default: "regular",
        choices: [
          { value: "regular", label: "Regular", extra_price: 0 },
          { value: "large", label: "Large", extra_price: 5000 },
        ],
      },
      {
        key: "topping",
        name: "Topping",
        choices: [{ value: "boba", label: "Boba", extra_price: 3000 }],
      },
    ],
    variants: [
      { options: { ukuran: "regular" }, price: 20000 },
      { options: { ukuran: "large" }, price: 25000 },
    ],
  };
  const transformedDetail = applyMarkupToProductDetail(rawDetail, 15);
  assert.equal(transformedDetail.price, 23000);
  assert.equal(transformedDetail.variants[1].price, 29000); // 25000 * 1.15 = 28750 -> 29000
  assert.equal(transformedDetail.options[0].choices[1].extra_price, 6000); // 29000 - 23000
  assert.equal(transformedDetail.options[1].choices[0].extra_price, 3500); // 3000 * 1.15 = 3450 -> 3500
});

test("validateMarkupPercent and gateway fee coverage check", () => {
  assert.equal(validateMarkupPercent(0), 0);
  assert.equal(validateMarkupPercent("15"), 15);
  assert.equal(validateMarkupPercent(500), 500);
  assert.throws(() => validateMarkupPercent(-1));
  assert.throws(() => validateMarkupPercent(501));
  assert.throws(() => validateMarkupPercent(12.5));

  assert.equal(calculateGatewayFeeEstimateBigInt(100000n, 5), 50n); // 0.05% of 100.000 = 50
  assert.equal(calculateGatewayFeeEstimateBigInt(100000n, 70), 700n); // 0.70% of 100.000 = 700
  assert.equal(doesMarkupCoverGatewayFee(15, 5).covered, true);
  assert.equal(doesMarkupCoverGatewayFee(0, 5).covered, false);
  assert.equal(doesMarkupCoverGatewayFee(0, 70).covered, false);
});

test("voucher discount estimation handles fixed, percent + maxDiscount, minOrder, and fallback 0", () => {
  const fixedRule = {
    usable: true,
    useVoucherPricing: true,
    discountType: "fixed",
    discountValue: 10000,
    minOrderIdr: 25000,
  };
  // Below minOrderIdr -> no discount
  assert.equal(estimateDiscountedCostIdr(20000n, fixedRule), 20000n);
  // Meets minOrderIdr -> 30000 - 10000 = 20000 -> sell at 15% = 23000
  const effFixed = estimateDiscountedCostIdr(30000n, fixedRule);
  assert.equal(effFixed, 20000n);
  assert.equal(calculateSellPriceBigInt(effFixed, 15), 23000n);

  const pctRule = {
    usable: true,
    useVoucherPricing: true,
    discountType: "percent",
    discountValue: 50,
    maxDiscountIdr: 12000,
  };
  // 50% of 20000 = 10000 (below cap 12000) -> 10000
  assert.equal(estimateDiscountedCostIdr(20000n, pctRule), 10000n);
  // 50% of 40000 = 20000 -> capped at 12000 -> 28000
  assert.equal(estimateDiscountedCostIdr(40000n, pctRule), 28000n);

  // Expired or unusable or disabled -> fallback 0 discount (full raw cost)
  assert.equal(
    estimateDiscountedCostIdr(30000n, {
      ...fixedRule,
      validUntil: new Date("2020-01-01T00:00:00Z"),
    }),
    30000n
  );
  assert.equal(
    estimateDiscountedCostIdr(30000n, { ...fixedRule, usable: false }),
    30000n
  );
  assert.equal(
    estimateDiscountedCostIdr(30000n, { ...fixedRule, useVoucherPricing: false }),
    30000n
  );

  // Conservative voucher name parser
  assert.deepEqual(parseConservativeVoucherName("Diskon 10rb"), {
    discountType: "fixed",
    discountValue: 10000,
    maxDiscountIdr: null,
    minOrderIdr: null,
  });
  assert.deepEqual(parseConservativeVoucherName("Potongan 50% maks Rp15.000"), {
    discountType: "percent",
    discountValue: 50,
    maxDiscountIdr: 15000,
    minOrderIdr: null,
  });
  assert.equal(parseConservativeVoucherName("Beli 1 Gratis 1"), null);
  assert.equal(parseConservativeVoucherName("Diskon hingga 50%"), null);
});

test("applyMarkupWithVoucherToMenuList & ProductDetail never leak voucher/account/cost fields", () => {
  const cache = {
    usable: true,
    useVoucherPricing: true,
    discountType: "fixed",
    discountValue: 5000,
    accountId: "acc_SECRET",
    voucherId: "vch_SECRET",
    voucherName: "Diskon 5rb",
  };
  const rawMenu = {
    merchant: "kopken",
    outlet_id: "out_1",
    groups: [
      {
        name: "Kopi",
        products: [{ id: "101", name: "Aren", price: 25000, image: null, sold_out: false, has_options: false }],
      },
    ],
  };
  const menuOut = applyMarkupWithVoucherToMenuList(rawMenu, 15, cache);
  // 25000 - 5000 = 20000 -> 20000 * 1.15 = 23000
  assert.equal(menuOut.groups[0].products[0].price, 23000);
  const serialized = JSON.stringify(menuOut);
  assert.equal(serialized.includes("acc_SECRET"), false);
  assert.equal(serialized.includes("vch_SECRET"), false);
  assert.equal(serialized.includes("accountId"), false);
  assert.equal(serialized.includes("voucherId"), false);
  assert.equal(serialized.includes("unitCostIdr"), false);

  const rawDetail = {
    merchant: "kopken",
    outlet_id: "out_1",
    id: "101",
    name: "Aren",
    price: 25000,
    image: null,
    sold_out: false,
    has_options: false,
    options: [],
    variants: [],
  };
  const detailOut = applyMarkupWithVoucherToProductDetail(rawDetail, 15, cache);
  assert.equal(detailOut.price, 23000);
  const detailSerialized = JSON.stringify(detailOut);
  assert.equal(detailSerialized.includes("acc_SECRET"), false);
  assert.equal(detailSerialized.includes("vch_SECRET"), false);
});

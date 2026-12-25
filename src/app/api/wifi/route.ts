import { WIFI_OUTLETS } from "@/data/storeData";

const SOURCE_URL = "https://nugraha.jasdor.page";
const REVALIDATE_SECONDS = 24 * 60 * 60;

function decodeHtmlText(value: string) {
    return value
        .replace(/<[^>]*>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .trim();
}

function scrapeWifiOutlets(html: string) {
    const tableStart = html.indexOf("j-wifi-table");
    if (tableStart === -1) return null;

    const knownBrands = new Map([
        ["kopken", WIFI_OUTLETS.find((outlet) => outlet.code === "KK")],
        ["tomoro", WIFI_OUTLETS.find((outlet) => outlet.code === "TM")],
        ["fore", WIFI_OUTLETS.find((outlet) => outlet.code === "FR")],
    ]);
    const outlets = [];
    const buttonPattern = /<button\b(?=[^>]*\bdata-wifi-brand=["']([^"']+)["'])[^>]*>([\s\S]*?)<\/button>/gi;

    for (const match of html.slice(tableStart).matchAll(buttonPattern)) {
        const brandId = match[1]?.toLowerCase();
        const fallback = knownBrands.get(brandId ?? "");
        if (!fallback) continue;

        const markup = match[2] ?? "";
        const ssidMatch = markup.match(
            /<span\b(?=[^>]*\bclass=["'][^"']*\bj-wifi-ssid\b[^"']*["'])[^>]*>([\s\S]*?)<\/span>/i
        );
        const passwordMatch = markup.match(
            /<span\b(?=[^>]*\bclass=["'][^"']*\bj-wifi-pass\b[^"']*["'])[^>]*>([\s\S]*?)<\/span>/i
        );
        const ssid = ssidMatch ? decodeHtmlText(ssidMatch[1]) : "";
        const password = passwordMatch ? decodeHtmlText(passwordMatch[1]) : "";

        if (ssid && password) outlets.push({ ...fallback, ssid, password });
    }

    return outlets.length ? outlets : null;
}

export async function GET() {
    try {
        const response = await fetch(SOURCE_URL, {
            headers: { "User-Agent": "jasdor-wifi-cache/1.0" },
            next: { revalidate: REVALIDATE_SECONDS },
        });

        if (!response.ok) return Response.json(WIFI_OUTLETS);

        const html = await response.text();
        const outlets = scrapeWifiOutlets(html);
        return Response.json(outlets ?? WIFI_OUTLETS);
    } catch {
        return Response.json(WIFI_OUTLETS);
    }
}
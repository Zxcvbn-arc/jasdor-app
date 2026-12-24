import { ShoppingCart } from 'lucide-react'
import Link from 'next/link'

export default function CartButton() {
    return (
        <Link
            href="/cart"
            className="flex p-3 rounded-md transition items-center justify-center bg-[#0c6950] hover:bg-[#08775c]/[0.8]"
        >
            <ShoppingCart size={24} className="shrink-0 text-white" />
        </Link>
    )
}

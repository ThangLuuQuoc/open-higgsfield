import type { Metadata } from "next"

import { ProductStudio } from "@/components/studios/product-studio"

export const metadata: Metadata = { title: "Product Studio" }

export default function ProductStudioPage() {
  return <ProductStudio />
}

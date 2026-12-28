import { OrganizationGate } from "@/components/auth/organization-gate"
import { TabBar } from "@/components/tab-bar"
import { TopNav } from "@/components/top-nav"

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <OrganizationGate />
      <TopNav />
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
      <TabBar />
    </>
  )
}

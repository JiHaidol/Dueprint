import { AppHeader } from "@/components/app-header";

export default function FlowLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader />
      <main className="flex w-full flex-1 flex-col">{children}</main>
    </div>
  );
}

import { AppHeader } from "@/components/app-header";

export default function FlowLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col px-4 print:px-0">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col py-6 print:py-0">{children}</main>
    </div>
  );
}

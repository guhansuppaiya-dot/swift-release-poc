import { Menu } from "lucide-react";
import { useState } from "react";
import { Breadcrumbs } from "@/components/shell/Breadcrumbs";
import { NavLinks } from "@/components/shell/SideNav";
import { ThemeMenu } from "@/components/shell/ThemeMenu";
import { UserMenu } from "@/components/shell/UserMenu";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export function TopBar() {
  const [open, setOpen] = useState(false);
  return (
    <header className="bg-background/95 sticky top-0 z-10 flex h-14 items-center gap-3 border-b px-4 backdrop-blur">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation">
            <Menu aria-hidden />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-64 p-4">
          <SheetTitle>Swift Release</SheetTitle>
          <SheetDescription className="sr-only">Main navigation</SheetDescription>
          <nav aria-label="Main" className="mt-4">
            <NavLinks onNavigate={() => setOpen(false)} />
          </nav>
        </SheetContent>
      </Sheet>
      <div className="min-w-0 flex-1">
        <Breadcrumbs />
      </div>
      <ThemeMenu />
      <UserMenu />
    </header>
  );
}

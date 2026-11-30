import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function NotFound() {
  return (
    <section className="mx-auto max-w-lg py-16 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground mt-2">The address you opened does not exist in Swift Release.</p>
      <Button asChild className="mt-6">
        <Link to="/">Go to Home</Link>
      </Button>
    </section>
  );
}

import { requireProduct } from "@/lib/route-guards";

interface Props {
  params: Promise<{ tenant: string; slug: string }>;
  children: React.ReactNode;
}

/**
 * Decides this route's status before any of the page streams, so a missing
 * product answers 404 and a merchant's redirect a real 308 with a Location
 * header even if a Suspense boundary is ever added inside the page. The read
 * is React-cached: the page's own requireProduct reuses it.
 *
 * The route has no loading.tsx on purpose (first-paint.test.ts): a route
 * skeleton puts the whole page in one hidden block that the browser can show
 * only after the last byte has arrived.
 */
export default async function ProductLayout({ params, children }: Props) {
  const { tenant, slug } = await params;
  await requireProduct(tenant, slug);
  return children;
}

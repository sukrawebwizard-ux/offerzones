const SUPABASE_OBJECT_PATH_MARKER = "/storage/v1/object/public/";

export function getOptimizedImageUrl(url: string | null | undefined, width = 640, height = 800) {
  if (!url) return null;
  if (!url.includes(SUPABASE_OBJECT_PATH_MARKER)) return url;

  try {
    const nextUrl = new URL(url);
    nextUrl.pathname = nextUrl.pathname.replace("/storage/v1/object/public/", "/storage/v1/render/image/public/");
    nextUrl.searchParams.set("width", String(width));
    nextUrl.searchParams.set("height", String(height));
    nextUrl.searchParams.set("resize", "cover");
    nextUrl.searchParams.set("quality", "75");
    return nextUrl.toString();
  } catch {
    return url;
  }
}

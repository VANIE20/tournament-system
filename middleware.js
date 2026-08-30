// Place this file at the ROOT of your project (same level as package.json),
// NOT inside /src.
//
// It intercepts requests to /leader/:token and swaps the <title> and
// og:title in the served index.html so link previews for leader links
// show "Submission - Kilong Youth Tournament" instead of the default
// "Dashboard - Kilong Youth Tournament".

export const config = {
  matcher: '/leader/:token*',
};

const LEADER_TITLE = 'Submission - Kilong Youth Tournament';

export default async function middleware(request) {
  // IMPORTANT: do NOT do `fetch(request)` here. This route is exactly what
  // the matcher above intercepts, so re-fetching it would invoke this same
  // middleware again -> infinite recursion -> MIDDLEWARE_INVOCATION_FAILED.
  //
  // Instead, fetch the built index.html directly by its own static path,
  // which does not match the /leader/:token* matcher.
  const origin = new URL(request.url).origin;
  const response = await fetch(new URL('/index.html', origin));
  const html = await response.text();

  const modified = html
    .replace(
      /<title>[^<]*<\/title>/,
      `<title>${LEADER_TITLE}</title>`
    )
    .replace(
      /<meta property="og:title" content="[^"]*"\s*\/>/,
      `<meta property="og:title" content="${LEADER_TITLE}" />`
    );

  return new Response(modified, {
    status: response.status,
    headers: response.headers,
  });
}
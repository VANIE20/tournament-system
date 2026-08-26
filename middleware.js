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
  // Fetch the normal index.html your app would have served for this route.
  const response = await fetch(request);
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
/**
 * The page behind a shared link. Messaging apps read its title and picture for their preview
 * and need the picture's full address, which only the Worker knows. People go straight to the game.
 */
export function sharePage(url: URL): Response {
  const n = Number(url.searchParams.get('wave'));
  // Only ever a small whole number, so it is safe to print.
  const wave = Number.isSafeInteger(n) && n > 0 && n < 1000 ? n : 0;
  const daily = url.searchParams.has('daily');
  const title = wave ? `${daily ? 'Daily challenge: can' : 'Can'} you get past wave ${wave}?` : 'Toybox Bastion';
  const query = [...(daily ? ['daily'] : []), ...(wave ? [`wave=${wave}`] : [])].join('&');
  const game = daily ? '/#daily' : '/';
  const about = 'Defend a tabletop toy set with towers and a hero you steer yourself. Free to play in your browser.';
  return new Response(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>${title}</title>
<meta name="robots" content="noindex">
<meta name="description" content="${about}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Toybox Bastion">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${about}">
<meta property="og:url" content="${url.origin}/share${query && `?${query}`}">
<meta property="og:image" content="${url.origin}/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A tin knight on a toy battlefield under the words Toybox Bastion">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=${game}">
<body style="background:#5b3a24;color:#fbf4e4;font:18px system-ui;text-align:center;padding-top:30vh">
<a href="${game}" style="color:inherit">Play Toybox Bastion</a>
`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}

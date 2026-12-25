var url_matches = [
	"/groups/*",
	"/communities/*"
];

function verifyPath(matches) {
  return roproApiAdapter.verifyPath(matches);
}

if (!verifyPath(url_matches)) throw new Error('RoPro Error: Invalid path!');

# Happy New Year 2027 Wish

React-powered personalized New Year wish page.

## Storage

- New wishes and edits are stored in `data/wishes.json` through `api.php`.
- The API stores names, wish IDs, edit tokens, timestamps, and the creator IP address.
- `data/wishes.json` is denied by Apache through `data/.htaccess`.
- Browser localStorage provides a fallback cache for shared links.
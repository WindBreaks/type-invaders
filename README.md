# Type Invaders

## GitHub Pages and Supabase

The frontend can use the existing address at https://windbreaks.github.io/type-invaders/.

1. Create a Supabase project and run [the SQL migration](supabase/migrations/202612080001_type_invaders.sql) once in its SQL Editor. The migration creates the tables, API, and Realtime publication.
2. In Supabase Authentication URL Configuration, set the Site URL to https://windbreaks.github.io/type-invaders/ and add https://windbreaks.github.io/type-invaders/index.html as a redirect URL. Keep Email enabled. If confirmation is enabled, players must verify their email before playing with a shared account.
3. Edit [cloud-config.js](cloud-config.js) with the Supabase Project URL and its public publishable key. Never put a secret key or a database password in the frontend.
4. Publish the configured branch from GitHub Pages using the repository root. Open the game in two independent browser sessions. Create two accounts, finish a game with a positive score, then send a message and like the other player's leaderboard entry. The other session should update without reloading.

Cloud players sign in with email and use their selected usernames in chat and the leaderboard. Local accounts and scores are stored separately from cloud accounts.

## Local demo

Leave both cloud settings empty and run the game and its API together with Node.js 24 or later.

```sh
node server.js
```

Open http://localhost:3000. To demo with two devices on the same Wi-Fi, open the host computer's LAN address on both devices, using port 3000. Windows Firewall may need to allow Node.js on the private network.

For the Node.js deployment option, run the app behind HTTPS, set `TYPE_INVADERS_HTTPS=1` for secure session cookies, and point `TYPE_INVADERS_DATA_DIR` to a persistent disk. The default database path is `data/type-invaders.sqlite`. The server listens on `PORT` when set.

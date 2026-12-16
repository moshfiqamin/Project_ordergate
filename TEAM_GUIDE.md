# Team guide

## Show the features
Download the project and double-click [`docs/team-demo.html`](docs/team-demo.html). It lists features 1 to 16, who presents each, which role to sign in as, and four example inputs with the expected result.

## Set up on your computer
You need Git, Node 22 and PostgreSQL 16 (running).

```bash
git clone https://github.com/moshfiqamin/Project_ordergate.git
cd Project_ordergate
npm install
cp .env.example .env
```

In `.env`, set `DATABASE_URL` to your own database and `AUTH_SECRET` to the output of `openssl rand -base64 32`. Then:

```bash
npm run db:deploy
npm run db:seed
npm run demo
```

Open http://localhost:3000.

## Contribute your own work
Use your own Git name and the email of your GitHub account, so your commits count as yours.

```bash
git config user.name "Your Name"
git config user.email "you@example.com"
git checkout -b feature/short-description
# make your change
npm test
git add -A
git commit -m "Describe your change"
git push -u origin HEAD
```

Open a pull request on GitHub and merge it with **Create a merge commit** (not squash). The repository owner must first add you under **Settings → Collaborators**.

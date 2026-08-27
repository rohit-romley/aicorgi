# Demo and video

## Public dashboard demo

```bash
npm run dev
# open http://localhost:5173/jobs.html
```

Without Chrome APIs the page installs an in-memory store and seeds a **labeled sample** resume (Jordan Hale — marked SAMPLE). Hosted build:

```bash
npm run build:demo
```

`vercel.json` points at `demo-dist`. After deploy, paste the URL into Hackathon Hub `demo_url` and at the top of the README.

## 60–90 second video script (`video_url`)

Record on a real LinkedIn job (unlisted YouTube or Loom):

1. Open a LinkedIn job. Sidebar plan appears. Corgi on the page. (10s)
2. Consent → Tailor. Click Analyze. Show **keyword overlap** helper, not a raw MATCH panic. (20s)
3. Click **Copy tailored bullet** / **Copy keywords**. Say out loud: you paste, we never submit. (15s)
4. Open Easy Apply if available. Show **sketch highlight** on matching fields. Click the real Apply yourself. (20s)
5. Confirm **I’ve applied**. Show captured title/company. Cut to Jobs → Applications + Tailored assist bar. (15s)

Do **not** show auto-submit. That is out of scope on purpose.

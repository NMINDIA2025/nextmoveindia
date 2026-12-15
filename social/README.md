# Social media renderer

Makes original, text-led creatives in the Next Move India colours:
- Carousel slides and single images (1080 x 1350), Facebook square posts (1080 x 1080)
- Reels (1080 x 1920 MP4, about 30 seconds) as animated text slideshows with fades

These are designed graphics, not filmed classes. There are no photos of children, no voice-over and no music.

Test locally (no database needed): `npm install && npx playwright install chromium && INPUT_JSON=sample.json node render.cjs`
Live: the GitHub workflow "Render social media creatives" runs every day at 08:15 IST, or on demand from the Actions tab.

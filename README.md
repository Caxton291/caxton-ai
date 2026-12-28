# Caxton AI

## Run on your computer
1. Install Node.js (LTS) from nodejs.org.
2. Create a free API key at console.groq.com/keys.
3. In this folder run:
   - Windows PowerShell: `$env:GROQ_API_KEY="your-key"; node server.js`
   - Mac or Linux: `GROQ_API_KEY=your-key node server.js`
4. Open http://localhost:3000

## Put it online
Upload the folder to a Node.js host (such as Render or Railway). Start command: `npm start`.
Add GROQ_API_KEY in the host's environment settings, then connect your own domain.

Never put the key in index.html or on GitHub. Change PER_HOUR and PER_DAY in server.js to suit your budget.

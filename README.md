# Statistics Calculator

Live demo: https://diar-statistika.netlify.app

Everything works online, including the AI assistant, which answers one message per minute for each visitor. You can also run it on your own computer with `FaqjaKryesore.bat`, without that limit.

A statistics calculator with charts, in Albanian, English and Turkish, with an optional AI assistant. You type in a list of numbers, and the page shows the statistical values, a sorted copy of the data and up to three charts.

## Features

**Values**
- Number of values (n), minimum and maximum
- Mean, median (Q2), mode and range
- First quartile (Q1), third quartile (Q3) and interquartile range (IQR)
- The sorted data
- You can choose which of mean, mode, range, median, Q1, Q3 and IQR are shown

The mean is shown with up to 4 decimal places, and `≈` marks a rounded value.

**Charts** (each can be turned on or off)
- **Bar chart** of how often each value appears. With more than 20 different values, they are grouped into the histogram classes.
- **Histogram** with up to 8 classes, and a table with the frequency and percentage of each class.
- **Pie chart** of each value's share. With more than 8 different values, it shows the classes instead.

**Entering data**
- Separate values with commas, semicolons, new lines or spaces.
- Use a **dot** for decimals: `2.5`. A comma always separates values, so `2,5` is read as two values (2 and 5).
- Do not use a comma for thousands: `1,000` is read as two values. If you write `1 000` with a space, the page may ask whether you mean one number (1000) or two.
- Up to 15 significant digits, with values between −10¹⁵ and 10¹⁵.

**Interface**
- Language switch: Shqip, English, Türkçe
- Light and dark theme
- A short guided tour (the `?` button)
- An **Example** button that fills in random numbers

**Assistant**
- Built-in ready-made answers about the mean, mode, median, range, quartiles, IQR, frequency, outliers and charts, using your data. These work without the internet.
- With the AI set up, your questions go to an AI model instead, with a **Fast** and a **Thorough** mode. If the AI does not answer, a ready-made answer is shown.

AI answers can be wrong, so check them against the calculated values.

## Notes on the methods

- **Quartiles:** Q1 is the median of the lower half of the sorted data and Q3 is the median of the upper half. When n is odd, the middle value is left out of both halves. For 1, 2, 3, 4, 5: Q1 = 1.5 and Q3 = 4.5. Other tools may use a different method and give different results.
- **Mode:** the value or values that appear most often. "No mode" means there is only one value, or there are different values that all appear the same number of times. If all values are the same (at least two), that value is the mode.
- **Classes:** `[a, b)` means from a up to b, without b. The last class, `[a, b]`, also includes b.

## Requirements

- Windows
- A web browser
- PowerShell (included with Windows), for the helper
- For the AI assistant only: an internet connection and an NVIDIA API key

## How to run

Double-click `FaqjaKryesore.bat` in the project root. A black window opens, and the page opens in your browser at a `localhost` address.

The black window is a small local helper. It serves the page to your browser and passes your questions to the AI service, so your key never reaches the page. **Keep it open while you use the AI assistant.** Close it when you are done.

You can also open `skedaret/FaqjaKryesore.html` directly. The calculator, the charts and the ready-made answers work this way, but the **AI assistant does not**.

## Setting up the AI assistant

1. Copy `ai/key.example.txt` to `ai/key.txt`.
2. In `key.txt`, replace `your-key-here` with your own NVIDIA API key.
3. Start the page with `FaqjaKryesore.bat`. If it is already running, close the black window and start it again.

`key.txt` is listed in `.gitignore` and is never committed. Do not share it.

If there is no `key.txt`, the black window asks for a key. You can paste one (it is not saved) or press Enter to continue without AI.

The AI assistant needs the internet. Your question, the recent conversation and your data (up to the first 300 values, with the results) are sent to NVIDIA's service, so do not enter private information.

## Hosting on Netlify

`netlify.toml` sets `skedaret` as the publish directory. Online, the AI assistant uses a Netlify Function, `netlify/functions/chat.mjs`, which does the same job as the local helper.

To turn the AI on:

1. In Netlify, open the project's environment variables and add `NVIDIA_API_KEY` with your key. Mark it as secret.
2. Deploy the site again, because a new variable only applies to new deploys.

Without the variable, the calculator, the charts and the ready-made answers still work.

Netlify stops a function after 60 seconds, so the function ends each request a little earlier and the page asks for the rest of the answer in a new request. Long answers therefore arrive in several parts, joined into one.

### Message limit

Online, each visitor can send **one new message per minute**. Visitors are told apart by IP address, so people on the same network (for example a school's Wi-Fi) share the limit. The extra requests for a long answer do not count. The local helper has no limit.

The limit is kept in Netlify Blobs, which needs no setup. IP addresses are stored only as a keyed hash, and `netlify/functions/cleanup.mjs` deletes entries older than a day.

## Folder structure

```
.
├── FaqjaKryesore.bat          starts the helper and opens the page
├── README.md
├── netlify.toml               hosting settings
├── netlify/functions/
│   ├── chat.mjs               the AI assistant online
│   └── cleanup.mjs            deletes old message limit entries once a day
├── package.json               the one dependency (Netlify Blobs)
├── ai/                        not published (the function uses the model lists)
│   ├── helper.ps1             local helper
│   ├── key.example.txt        template for key.txt
│   ├── models.txt             models for Thorough mode
│   └── models-fast.txt        models for Fast mode
└── skedaret/                  the website
    ├── index.html             redirects to the page
    ├── FaqjaKryesore.html     the page
    ├── css/                   styles
    └── js/
        ├── statistics.js      calculations
        ├── charts.js          charts
        ├── app.js             page controls and results
        ├── i18n.js            languages
        ├── assistant.js       assistant panel and ready-made answers
        ├── ai.js              connection to the AI
        ├── tour.js            guided tour
        └── vendor/            Chart.js (MIT license)
```

## Author

Diar Kelmendi: https://github.com/diar-kelmendi

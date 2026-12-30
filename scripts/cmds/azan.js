const axios = require("axios");
const moment = require("moment-timezone");

const TIMEZONE = "Asia/Dhaka";
const CITY = "Dhaka";
const COUNTRY = "Bangladesh";

// শুধু রমজান মাসে সেহরি ও ইফতারের রিমাইন্ডার পাঠাতে চাইলে true করে দাও
const ONLY_SEHRI_IFTAR_IN_RAMADAN = false;

let prayerTimes = {};
let hijriInfo = {};
let lastFetchedDate = "";
let sentToday = {};
let intervalId = null;

// ===== FETCH BANGLADESH PRAYER TIMES (ISLAMIC FOUNDATION / HANAFI) =====
async function fetchPrayerTimes() {
  try {
    const today = moment().tz(TIMEZONE).format("DD-MM-YYYY");

    // method=1 (University of Islamic Sciences, Karachi -> 18°/18°, BD standard)
    // school=1 (Hanafi -> accurate Asr time for Bangladesh)
    const url = `https://api.aladhan.com/v1/timingsByCity/${today}?city=${encodeURIComponent(
      CITY
    )}&country=${encodeURIComponent(COUNTRY)}&method=1&school=1`;

    const res = await axios.get(url, { timeout: 15000 });
    const data = res.data?.data;

    if (!data?.timings) {
      throw new Error("Invalid API response from AlAdhan");
    }

    prayerTimes = data.timings;
    hijriInfo = data.date?.hijri || {};
    lastFetchedDate = today;
    sentToday = {};

    console.log(`✅ Bangladesh Prayer Times updated (${today}):`, {
      Fajr: cleanTime(prayerTimes.Fajr),
      Dhuhr: cleanTime(prayerTimes.Dhuhr),
      Asr: cleanTime(prayerTimes.Asr),
      Maghrib: cleanTime(prayerTimes.Maghrib),
      Isha: cleanTime(prayerTimes.Isha),
    });
    return true;
  } catch (err) {
    console.error("❌ Failed to fetch prayer times:", err.message);
    return false;
  }
}

// ===== HELPERS =====
function cleanTime(timeStr) {
  return String(timeStr || "").replace(/\s*\(.*?\)/g, "").trim();
}

function toTimeObj(timeStr) {
  return moment.tz(cleanTime(timeStr), "HH:mm", TIMEZONE);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getActiveThreadIDs(api) {
  // 1. GoatBot v2 database thakle shekhan theke active group neya
  if (Array.isArray(global.db?.allThreadData) && global.db.allThreadData.length > 0) {
    return global.db.allThreadData
      .filter((t) => t.threadID && t.banned?.status !== true)
      .map((t) => t.threadID);
  }

  // 2. Fallback: api.getThreadList (Promise + Callback both supported)
  try {
    const threads = await new Promise((resolve, reject) => {
      if (typeof api.getThreadList !== "function") return resolve([]);
      let settled = false;
      const ret = api.getThreadList(100, null, ["INBOX"], (err, list) => {
        if (settled) return;
        settled = true;
        if (err) reject(err);
        else resolve(list || []);
      });
      if (ret && typeof ret.then === "function") {
        ret
          .then((list) => {
            if (!settled) {
              settled = true;
              resolve(list || []);
            }
          })
          .catch((err) => {
            if (!settled) {
              settled = true;
              reject(err);
            }
          });
      }
    });

    return threads
      .filter((t) => t.isSubscribed !== false && (t.threadID || t.id))
      .map((t) => t.threadID || t.id);
  } catch (err) {
    console.error("❌ getThreadList error:", err.message);
    return [];
  }
}

async function sendMessageSafe(api, msg, threadID) {
  return new Promise((resolve) => {
    try {
      const ret = api.sendMessage(msg, threadID, (err) => {
        if (err) console.error(`⚠️ Send failed (${threadID}):`, err.error || err.message || err);
        resolve();
      });
      if (ret && typeof ret.then === "function") {
        ret.then(() => resolve()).catch(() => resolve());
      }
    } catch (_) {
      resolve();
    }
  });
}

// ===== START BOT =====
async function startGoatRamadanBotAuto(api) {
  if (intervalId) clearInterval(intervalId);

  await fetchPrayerTimes();

  // Check every 30s so no minute is skipped due to timer drift
  intervalId = setInterval(async () => {
    try {
      const now = moment().tz(TIMEZONE);
      const todayStr = now.format("DD-MM-YYYY");
      const currentTime = now.format("HH:mm");

      // Notun din hole ba data na thakle fetch kora
      if (lastFetchedDate !== todayStr || !prayerTimes.Fajr) {
        const ok = await fetchPrayerTimes();
        if (!ok || !prayerTimes.Fajr) return;
      }

      const fajrTime = toTimeObj(prayerTimes.Fajr);
      const dhuhrTime = toTimeObj(prayerTimes.Dhuhr);
      const asrTime = toTimeObj(prayerTimes.Asr);
      const maghribTime = toTimeObj(prayerTimes.Maghrib);
      const ishaTime = toTimeObj(prayerTimes.Isha);

      const isRamadan = Number(hijriInfo?.month?.number) === 9;
      const allowSehriIftar = !ONLY_SEHRI_IFTAR_IN_RAMADAN || isRamadan;

      // 🌙 Sehri reminder: 30 min before Fajr, every 5 min (30, 25, 20, 15, 10, 5 min left)
      const sehriStart = fajrTime.clone().subtract(30, "minutes");
      const diffMin = now.diff(sehriStart, "minutes");
      const isSehriTime = allowSehriIftar && diffMin >= 0 && diffMin < 30 && diffMin % 5 === 0;

      // 🌇 Iftar (Maghrib)
      const iftarTime24 = maghribTime.format("HH:mm");
      const iftarTime12 = maghribTime.format("hh:mm A");

      const namazMsgs = {
        Fajr: `🌙 *ফজর নামাজ (Fajr Azan)*\n⏰ সময়: ${fajrTime.format("hh:mm A")}\n🇧🇩 ঢাকা, বাংলাদেশ\nনামাজ পড়ুন, নিশ্চয়ই নামাজ সকল অশ্লীল ও মন্দ কাজ থেকে বিরত রাখে 🤲`,
        Dhuhr: `☀️ *যোহর নামাজ (Dhuhr Azan)*\n⏰ সময়: ${dhuhrTime.format("hh:mm A")}\n🇧🇩 ঢাকা, বাংলাদেশ\nনামাজের সময় হয়েছে, নামাজ আদায় করুন 🤲`,
        Asr: `🌤️ *আসর নামাজ (Asr Azan)*\n⏰ সময়: ${asrTime.format("hh:mm A")}\n🇧🇩 ঢাকা, বাংলাদেশ\nনামাজের সময় হয়েছে, নামাজ আদায় করুন 🤲`,
        Maghrib: `🌇 *মাগরিব নামাজ (Maghrib Azan)*\n⏰ সময়: ${maghribTime.format("hh:mm A")}\n🇧🇩 ঢাকা, বাংলাদেশ\nনামাজের সময় হয়েছে, নামাজ আদায় করুন 🤲`,
        Isha: `🌃 *এশা নামাজ (Isha Azan)*\n⏰ সময়: ${ishaTime.format("hh:mm A")}\n🇧🇩 ঢাকা, বাংলাদেশ\nনামাজের সময় হয়েছে, নামাজ আদায় করুন 🤲`,
      };

      // Check kono alert ekhon pathano dorkar kina (aage check korle getThreadList bar bar call hobe na)
      const duePrayers = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"].filter(
        (name) => currentTime === toTimeObj(prayerTimes[name]).format("HH:mm")
      );
      const isIftarNow = allowSehriIftar && currentTime === iftarTime24;

      if (!isSehriTime && !isIftarNow && duePrayers.length === 0) return;

      const threadIDs = await getActiveThreadIDs(api);
      if (!threadIDs.length) return;

      for (const threadID of threadIDs) {
        let sentSomething = false;

        // 🔔 Sehri Reminder
        if (isSehriTime && !sentToday[`Sehri_${threadID}_${diffMin}`]) {
          const remaining = 30 - diffMin;
          await sendMessageSafe(
            api,
            `🌙 *সেহরির সময় সতর্কতা (Sehri Reminder)*\n⏳ ফজরের আজান/শেষ সময়: ${fajrTime.format("hh:mm A")} (বাকি ${remaining} মিনিট)\n🕒 বর্তমান সময়: ${now.format("hh:mm A")}\n🇧🇩 ঢাকা, বাংলাদেশ\nতাড়াহুড়া করে সেহরি শেষ করুন এবং নিয়ত করে নিন।`,
            threadID
          );
          sentToday[`Sehri_${threadID}_${diffMin}`] = true;
          sentSomething = true;
        }

        // 🔔 Iftar Reminder
        if (isIftarNow && !sentToday[`Iftar_${threadID}`]) {
          await sendMessageSafe(
            api,
            `🌇 *ইফতারের সময় (Iftar Time)*\nআল্লাহু আকবর! ইফতার করার সময় হয়েছে 🤲\n⏰ সময়: ${iftarTime12}\n🇧🇩 ঢাকা, বাংলাদেশ`,
            threadID
          );
          sentToday[`Iftar_${threadID}`] = true;
          sentSomething = true;
        }

        // 🔔 5 Waqt Namaz
        for (const name of duePrayers) {
          if (!sentToday[`${name}_${threadID}`]) {
            await sendMessageSafe(api, namazMsgs[name], threadID);
            sentToday[`${name}_${threadID}`] = true;
            sentSomething = true;
          }
        }

        // Facebook rate-limit erate choto delay
        if (sentSomething) await sleep(600);
      }
    } catch (err) {
      console.error("❌ Interval loop error:", err.message);
    }
  }, 30000);
}

module.exports = startGoatRamadanBotAuto;
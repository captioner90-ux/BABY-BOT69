const axios = require("axios");

let cachedBaseUrl = null;
let lastFetchTime = 0;
const CACHE_DURATION = 10 * 60 * 1000; // 10 minutes cache

// Dynamic API URL fetch (with cache)
const getBaseApiUrl = async () => {
    const now = Date.now();
    if (cachedBaseUrl && now - lastFetchTime < CACHE_DURATION) {
        return cachedBaseUrl;
    }
    try {
        const base = await axios.get(
            "https://raw.githubusercontent.com/mahmudx7/HINATA/main/baseApiUrl.json",
            { timeout: 10000 }
        );
        if (base.data?.mahmud) {
            cachedBaseUrl = base.data.mahmud;
            lastFetchTime = now;
            return cachedBaseUrl;
        }
    } catch (e) {}
    return cachedBaseUrl || "https://noobs-api.top";
};

// Longest triggers first so "zero two" matches before "zero"
const triggerWords = ["zero two", "baby", "janu", "zero", "bby", "bot", "বট"];

const randomReplies = [
    "- 𝙴𝙸 𝙼𝙴𝚈𝙴 𝙰𝙼𝙰𝚁 𝙱𝙾𝚂𝚂 𝙰𝚈𝙰𝙽𝚄 𝚃𝚄𝙼𝙰𝙺𝙴 𝙺𝙷𝚄𝙹𝙲𝙷𝙴 😻",
    "-𝙂𝙖𝙮𝙚𝙨-🤗-যৌবনের কসম দিয়ে আমারে 𝐁𝐥𝐚𝐜𝐤𝐦𝐚𝐢𝐥 করা হচ্ছে-🥲🤦🏻",
    "-বেশি বেবি বেবি করলে এমন লাথি দিমু বংশের বাতি নিভে যাবে-😾😎",
    "𝗕𝗯𝘆 না বলে 𝗕𝗼𝘄 𝗫𝗮𝗮'𝗻 বলো-🫣🥺",
    "-আম গাছে আম নাই ঢিল কেন মারো-🙄-তোমার সাথে প্রেম নাই-🥺-বেবি কেন ডাকো-😐🤭",
    "-মন সুন্দর বানাও-🤗-মুখের জন্য snapchat তো আছেই-🙂👻",
    "-আমি তোমার সিনিয়র আপু ওকে-😼-সম্মান দেও-😽🤗",
    "-এই এই তোর পরীক্ষা কবে?_শুধু 𝗕𝗯𝘆 𝗯𝗯𝘆 করিস-😾🫡",
    "শুনবো না😼তুমি আমাকে প্রেম করাই দাও নাই🥺পচা তুমি🥺",
    "-কতদিন হয়ে গেলো বিছানায় মুতি না-😿-মিস ইউ নেংটা কাল-🥺🤧",
    "-তোরা যে হারে 𝗕𝗯𝘆 ডাকছিস আমিতো সত্যি বাচ্চা হয়ে যাবো-☹️🤭",
    "তোর বাড়ি কি মাল দিপ গ্রামে? 😵‍💫",
    "𝗢𝗶𝗶 ঘুমানোর আগে তোমার মনটা কোথায় রেখে ঘুমাও..!!🤔_নাহ মানে একটু চুরি করতাম-😘🍓",
    "তুই এত স্মার্ট না-🤧-গুগলও তোকে সার্চ দিলে ভাবে “𝗔𝗿𝗲 𝘆𝗼𝘂 𝘀𝘂𝗿𝗲?”🐸",
    "🍺 এই নাও জুস খাও..! জানু বলতে বলতে হাপাই গেছো না-🥺😴",
    "আজকে প্রপোজ করে দেখো রাজি হইয়া যামু-😌🤗😇",
    "-𝗢𝗶𝗶 মামা_আর ডাকিস না প্লিজ ৩২ তারিখ আমার বিয়ে-🥹🐤",
    "𝗛𝗮𝗮 জানু_এইদিক এ আসো 𝗞𝗶𝘀𝘀 দেই-🤭😘",
    "-আমাকে বেশি ডাকলে_আমি কিন্তু 𝗞𝗶𝘀𝘀 করে দেবো-😘🥱",
    "-তোর তো বিয়ে হয় নাই বেবি পাইলি কই-🤦🏻-পরকিয়া করছোছ নাকি শালা-🥲🤧"
];

module.exports = {
    config: {
        name: "baby",
        version: "15.1.0",
        author: "AYAN BBE",
        countDown: 0,
        role: 0,
        description: "Bot responds to specific nicknames with funny dialogues.",
        category: "fun",
        guide: {
            en: "{pn} [text]\n{pn} teach [ask] - [reply]"
        }
    },

    onStart: async function ({ api, event, args, usersData, commandName }) {
        const { threadID, messageID, senderID } = event;
        const cmdName = commandName || "baby";

        try {
            const baseUrl = await getBaseApiUrl();
            const name = await usersData.getName(senderID);

            if (!args[0]) {
                return api.sendMessage({
                    body: `「 ${name} 」\n𝙱𝙰𝙱𝚈 𝙰𝙼𝙰𝚁 𝙷𝙴𝙰𝚁𝚃 𝚃𝚄𝙼𝙰𝚁 𝚆𝙸𝙵𝙸 𝙴𝚁 𝚂𝙰𝚃𝙷𝙴 𝙲𝙾𝙽𝙽𝙴𝙲𝚃𝙴𝙳 🩷`,
                    mentions: [{ tag: name, id: senderID }]
                }, threadID, (err, info) => {
                    if (!err && info) {
                        global.GoatBot?.onReply?.set(info.messageID, {
                            commandName: cmdName,
                            messageID: info.messageID,
                            author: senderID
                        });
                    }
                }, messageID);
            }

            const action = args[0].toLowerCase();

            if (action === "teach") {
                const input = args.slice(1).join(" ");
                const [rawTrigger, ...responsesArr] = input.split(" - ");
                const trigger = rawTrigger?.trim();
                const responses = responsesArr.join(" - ").trim();

                if (!trigger || !responses) {
                    return api.sendMessage("⚠️ Format: teach ask - reply", threadID, messageID);
                }

                await axios.post(`${baseUrl}/api/jan/teach`, {
                    trigger,
                    responses,
                    userID: senderID
                }, { timeout: 15000 });

                return api.sendMessage(
                    `✅ শিখিয়ে দিলে তো! এখন থেকে কেউ "${trigger}" বললে আমি "${responses}" বলবো।`,
                    threadID,
                    messageID
                );
            }

            const res = await axios.post(`${baseUrl}/api/hinata`, {
                text: args.join(" "),
                style: 3,
                attachments: event.attachments || []
            }, { timeout: 15000 });

            const replyMsg = res.data?.message;
            if (!replyMsg) {
                return api.sendMessage("API থেকে কোনো উত্তর পাওয়া যায়নি! ❌", threadID, messageID);
            }

            return api.sendMessage(replyMsg, threadID, (err, info) => {
                if (!err && info) {
                    global.GoatBot?.onReply?.set(info.messageID, {
                        commandName: cmdName,
                        messageID: info.messageID,
                        author: senderID
                    });
                }
            }, messageID);

        } catch (err) {
            console.error("baby onStart error:", err?.message || err);
            return api.sendMessage("API Busy! ❌", threadID, messageID);
        }
    },

    onReply: async function ({ api, event, commandName }) {
        if (api.getCurrentUserID() == event.senderID) return;
        const cmdName = commandName || "baby";

        try {
            const baseUrl = await getBaseApiUrl();
            const res = await axios.post(`${baseUrl}/api/hinata`, {
                text: event.body?.trim().toLowerCase() || "হাই",
                style: 3,
                attachments: event.attachments || []
            }, { timeout: 15000 });

            const replyMsg = res.data?.message;
            if (!replyMsg) return;

            return api.sendMessage(replyMsg, event.threadID, (err, info) => {
                if (!err && info) {
                    global.GoatBot?.onReply?.set(info.messageID, {
                        commandName: cmdName,
                        messageID: info.messageID,
                        author: event.senderID
                    });
                }
            }, event.messageID);
        } catch (err) {
            console.error("baby onReply error:", err?.message || err);
        }
    },

    onChat: async function ({ api, event, usersData, commandName }) {
        const { body, senderID, threadID, messageID } = event;
        if (!body || senderID == api.getCurrentUserID()) return;

        const cmdName = commandName || "baby";

        // Prevent double reply if this message is already handled by onReply
        if (
            event.messageReply &&
            global.GoatBot?.onReply?.get(event.messageReply.messageID)?.commandName === cmdName
        ) {
            return;
        }

        const trimmedBody = body.trim();
        const lowerBody = trimmedBody.toLowerCase();

        // Match whole trigger word (must end or be followed by space/punctuation)
        const matchedTrigger = triggerWords.find((word) => {
            if (!lowerBody.startsWith(word)) return false;
            const nextChar = lowerBody.slice(word.length, word.length + 1);
            return nextChar === "" || /^[\s,!.?~:;]/.test(nextChar);
        });

        if (!matchedTrigger) return;

        const text = trimmedBody.slice(matchedTrigger.length).trim();

        try {
            if (!text) {
                const name = await usersData.getName(senderID);
                const rand = randomReplies[Math.floor(Math.random() * randomReplies.length)];

                return api.sendMessage({
                    body: `「 ${name} 」\n\n${rand}`,
                    mentions: [{ tag: name, id: senderID }]
                }, threadID, (err, info) => {
                    if (!err && info) {
                        global.GoatBot?.onReply?.set(info.messageID, {
                            commandName: cmdName,
                            messageID: info.messageID,
                            author: senderID
                        });
                    }
                }, messageID);
            }

            const baseUrl = await getBaseApiUrl();
            const { data } = await axios.post(`${baseUrl}/api/hinata`, {
                text,
                style: 3
            }, { timeout: 15000 });

            if (!data?.message) return;

            return api.sendMessage(data.message, threadID, (err, info) => {
                if (!err && info) {
                    global.GoatBot?.onReply?.set(info.messageID, {
                        commandName: cmdName,
                        messageID: info.messageID,
                        author: senderID
                    });
                }
            }, messageID);
        } catch (err) {
            console.error("baby onChat error:", err?.message || err);
        }
    }
};
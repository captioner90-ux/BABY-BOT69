const fs = require("fs-extra");
const path = require("path");

module.exports = {
	config: {
		name: "backupdata",
		version: "1.4",
		author: "NTKhang",
		countDown: 5,
		role: 2,
		description: {
			vi: "Sao lưu dữ liệu của bot (threads, users, dashboard, globalData)",
			en: "Backup data of bot (threads, users, dashboard, globalData)",
			bn: "বটের সমস্ত ডাটা (threads, users, dashboard, globalData) ব্যাকআপ নিন"
		},
		category: "owner",
		guide: {
			en: "   {pn}"
		}
	},

	langs: {
		vi: {
			backedUp: "Đã sao lưu dữ liệu của bot vào thư mục scripts/cmds/tmp",
			uploadFailed: "Đã sao lưu dữ liệu vào thư mục scripts/cmds/tmp nhưng không thể gửi tệp qua Messenger (có thể tệp quá lớn).",
			error: "❌ Đã xảy ra lỗi khi sao lưu dữ liệu: %1"
		},
		en: {
			backedUp: "Bot data has been backed up to the scripts/cmds/tmp folder",
			uploadFailed: "Bot data has been backed up to scripts/cmds/tmp, but failed to send attachments via Messenger (files may exceed the size limit).",
			error: "❌ Failed to backup data: %1"
		},
		bn: {
			backedUp: "বটের ডাটা scripts/cmds/tmp ফোল্ডারে ব্যাকআপ করা হয়েছে ✅",
			uploadFailed: "বটের ডাটা scripts/cmds/tmp ফোল্ডারে সেভ হয়েছে, তবে মেসেঞ্জারে ফাইল পাঠানো যায়নি (ফাইলের সাইজ বড় হতে পারে)।",
			error: "❌ ডাটা ব্যাকআপ করতে সমস্যা হয়েছে: %1"
		}
	},

	onStart: async function ({ message, getLang, threadsData, usersData, dashBoardData, globalData }) {
		try {
			const [globalDataBackup, threadsDataBackup, usersDataBackup, dashBoardDataBackup] = await Promise.all([
				globalData?.getAll ? globalData.getAll() : [],
				threadsData?.getAll ? threadsData.getAll() : [],
				usersData?.getAll ? usersData.getAll() : [],
				dashBoardData?.getAll ? dashBoardData.getAll() : []
			]);

			const tmpDir = path.join(__dirname, "tmp");
			await fs.ensureDir(tmpDir); // tmp ফোল্ডার না থাকলে অটো তৈরি করবে

			const pathThreads = path.join(tmpDir, "threadsData.json");
			const pathUsers = path.join(tmpDir, "usersData.json");
			const pathDashBoard = path.join(tmpDir, "dashBoardData.json");
			const pathGlobal = path.join(tmpDir, "globalData.json");

			await Promise.all([
				fs.writeFile(pathThreads, JSON.stringify(threadsDataBackup || [], null, 2), "utf8"),
				fs.writeFile(pathUsers, JSON.stringify(usersDataBackup || [], null, 2), "utf8"),
				fs.writeFile(pathDashBoard, JSON.stringify(dashBoardDataBackup || [], null, 2), "utf8"),
				fs.writeFile(pathGlobal, JSON.stringify(globalDataBackup || [], null, 2), "utf8")
			]);

			try {
				await message.reply({
					body: getLang("backedUp"),
					attachment: [
						fs.createReadStream(pathThreads),
						fs.createReadStream(pathUsers),
						fs.createReadStream(pathDashBoard),
						fs.createReadStream(pathGlobal)
					]
				});
			} catch (uploadErr) {
				console.error("backupdata upload error:", uploadErr);
				await message.reply(getLang("uploadFailed"));
			}
		} catch (err) {
			console.error("backupdata error:", err);
			return message.reply(getLang("error", err.message || "Unknown error"));
		}
	}
};
const { getStreamsFromAttachment, log } = global.utils;
const mediaTypes = ["photo", "png", "animated_image", "video", "audio"];

async function sendMessageSafe(api, formMessage, threadID, replyToMessageID = null) {
	const sendOnce = (replyID) =>
		new Promise((resolve, reject) => {
			let settled = false;
			const cb = (err, info) => {
				if (settled) return;
				settled = true;
				if (err) reject(err);
				else resolve(info);
			};
			try {
				const ret = replyID
					? api.sendMessage(formMessage, threadID, cb, replyID)
					: api.sendMessage(formMessage, threadID, cb);

				if (ret && typeof ret.then === "function") {
					ret
						.then((info) => {
							if (!settled) {
								settled = true;
								resolve(info);
							}
						})
						.catch((err) => {
							if (!settled) {
								settled = true;
								reject(err);
							}
						});
				}
			} catch (err) {
				if (!settled) {
					settled = true;
					reject(err);
				}
			}
		});

	try {
		return await sendOnce(replyToMessageID);
	} catch (err) {
		// যদি রিপ্লাই করা মেসেজটি ডিলিট/আনসেন্ড হয়ে থাকে, তাহলে সরাসরি মেসেজ পাঠাবে
		if (replyToMessageID) {
			return await sendOnce(null);
		}
		throw err;
	}
}

module.exports = {
	config: {
		name: "callad",
		version: "1.8",
		author: "NTKhang",
		countDown: 5,
		role: 0,
		description: {
			vi: "gửi báo cáo, góp ý, báo lỗi,... của bạn về admin bot",
			en: "send report, feedback, bug,... to admin bot",
			bn: "বট এডমিনের কাছে রিপোর্ট বা মতামত পাঠান"
		},
		category: "contacts admin",
		guide: {
			vi: "   {pn} <tin nhắn>",
			en: "   {pn} <message>"
		}
	},

	langs: {
		vi: {
			missingMessage: "Vui lòng nhập tin nhắn bạn muốn gửi về admin",
			sendByGroup: "\n- Được gửi từ nhóm: %1\n- Thread ID: %2",
			sendByUser: "\n- Được gửi từ người dùng",
			content: "\n\nNội dung:\n─────────────────\n%1\n─────────────────\nPhản hồi tin nhắn này để gửi tin nhắn về người dùng",
			success: "Đã gửi tin nhắn của bạn về %1 admin thành công!\n%2",
			failed: "Đã có lỗi xảy ra khi gửi tin nhắn của bạn về %1 admin\n%2\nKiểm tra console để biết thêm chi tiết",
			reply: "📍 Phản hồi từ admin %1:\n─────────────────\n%2\n─────────────────\nPhản hồi tin nhắn này để tiếp tục gửi tin nhắn về admin",
			replySuccess: "Đã gửi phản hồi của bạn về admin thành công!",
			feedback: "📝 Phản hồi từ người dùng %1:\n- User ID: %2%3\n\nNội dung:\n─────────────────\n%4\n─────────────────\nPhản hồi tin nhắn này để gửi tin nhắn về người dùng",
			replyUserSuccess: "Đã gửi phản hồi của bạn về người dùng thành công!",
			noAdmin: "Hiện tại bot chưa có admin nào"
		},
		en: {
			missingMessage: "Please enter the message you want to send to admin",
			sendByGroup: "\n- Sent from group: %1\n- Thread ID: %2",
			sendByUser: "\n- Sent from user",
			content: "\n\nContent:\n─────────────────\n%1\n─────────────────\nReply this message to send message to user",
			success: "Sent your message to %1 admin successfully!\n%2",
			failed: "\nAn error occurred while sending your message to %1 admin\n%2\nCheck console for more details",
			reply: "📍 Reply from admin %1:\n─────────────────\n%2\n─────────────────\nReply this message to continue send message to admin",
			replySuccess: "Sent your reply to admin successfully!",
			feedback: "📝 Feedback from user %1:\n- User ID: %2%3\n\nContent:\n─────────────────\n%4\n─────────────────\nReply this message to send message to user",
			replyUserSuccess: "Sent your reply to user successfully!",
			noAdmin: "Bot has no admin at the moment"
		}
	},

	onStart: async function ({ args, message, event, usersData, threadsData, api, commandName, getLang }) {
		const config = global.GoatBot?.config || {};
		const adminBot = Array.isArray(config.adminBot) ? config.adminBot : [];

		if (adminBot.length === 0)
			return message.reply(getLang("noAdmin"));

		const rawAttachments = [
			...(event.attachments || []),
			...(event.messageReply?.attachments || [])
		].filter((item) => mediaTypes.includes(item.type));

		const textContent = args.join(" ").trim();
		if (!textContent && rawAttachments.length === 0)
			return message.reply(getLang("missingMessage"));

		const { senderID, threadID, isGroup } = event;
		const senderName = (await usersData.getName(senderID).catch(() => null)) || "User";

		let groupLine = getLang("sendByUser");
		if (isGroup) {
			let threadName = "Unknown Group";
			try {
				const tData = await threadsData.get(threadID);
				threadName = tData?.threadName || (await api.getThreadInfo(threadID))?.threadName || "Unknown Group";
			} catch (_) {}
			groupLine = getLang("sendByGroup", threadName, threadID);
		}

		const msg = "==📨️ CALL ADMIN 📨️=="
			+ `\n- User Name: ${senderName}`
			+ `\n- User ID: ${senderID}`
			+ groupLine;

		const bodyText = msg + getLang("content", textContent || "(Media Attachment)");

		const successIDs = [];
		const failedIDs = [];
		const adminNames = await Promise.all(
			adminBot.map(async (item) => ({
				id: item,
				name: (await usersData.getName(item).catch(() => null)) || String(item)
			}))
		);

		for (const uid of adminBot) {
			try {
				// প্রতিটি এডমিনের জন্য আলাদা স্ট্রিম তৈরি করা হচ্ছে যাতে একাধিক এডমিন থাকলে স্ট্রিম শেষ না হয়
				const attachmentStreams = rawAttachments.length > 0
					? await getStreamsFromAttachment(rawAttachments)
					: [];

				const formMessage = {
					body: bodyText,
					mentions: [{ id: senderID, tag: senderName }],
					...(attachmentStreams.length > 0 ? { attachment: attachmentStreams } : {})
				};

				const messageSend = await sendMessageSafe(api, formMessage, uid);
				successIDs.push(uid);

				if (messageSend?.messageID) {
					global.GoatBot.onReply.set(messageSend.messageID, {
						commandName,
						messageID: messageSend.messageID,
						threadID,
						messageIDSender: event.messageID,
						type: "userCallAdmin"
					});
				}
			} catch (err) {
				failedIDs.push({
					adminID: uid,
					error: err
				});
			}
		}

		let msg2 = "";
		const mentionsOut = [];

		if (successIDs.length > 0) {
			const successAdmins = adminNames.filter((item) => successIDs.includes(item.id));
			msg2 += getLang(
				"success",
				successIDs.length,
				successAdmins.map((item) => `• @${item.name} (${item.id})`).join("\n")
			);
			for (const item of successAdmins) {
				mentionsOut.push({ id: item.id, tag: `@${item.name}` });
			}
		}

		if (failedIDs.length > 0) {
			msg2 += getLang(
				"failed",
				failedIDs.length,
				failedIDs
					.map((item) => {
						const name = adminNames.find((a) => a.id == item.adminID)?.name || item.adminID;
						return `• ${name} (${item.adminID})`;
					})
					.join("\n")
			);
			log.err("CALL ADMIN", failedIDs);
		}

		return message.reply({
			body: msg2,
			...(mentionsOut.length > 0 ? { mentions: mentionsOut } : {})
		});
	},

	onReply: async ({ args, event, api, message, Reply, usersData, threadsData, commandName, getLang }) => {
		if (event.senderID == api.getCurrentUserID()) return;

		const { type, threadID, messageIDSender } = Reply;
		const senderName = (await usersData.getName(event.senderID).catch(() => null)) || "User";
		const { isGroup } = event;
		const rawAttachments = (event.attachments || []).filter((item) => mediaTypes.includes(item.type));
		const textContent = args.join(" ").trim() || (rawAttachments.length > 0 ? "(Media Attachment)" : "");

		if (!textContent && rawAttachments.length === 0) return;

		try {
			switch (type) {
				case "userCallAdmin": {
					const attachmentStreams = rawAttachments.length > 0
						? await getStreamsFromAttachment(rawAttachments)
						: [];

					const formMessage = {
						body: getLang("reply", senderName, textContent),
						mentions: [{ id: event.senderID, tag: senderName }],
						...(attachmentStreams.length > 0 ? { attachment: attachmentStreams } : {})
					};

					const info = await sendMessageSafe(api, formMessage, threadID, messageIDSender);
					await message.reply(getLang("replyUserSuccess"));

					if (info?.messageID) {
						global.GoatBot.onReply.set(info.messageID, {
							commandName,
							messageID: info.messageID,
							messageIDSender: event.messageID,
							threadID: event.threadID,
							type: "adminReply"
						});
					}
					break;
				}
				case "adminReply": {
					let sendByGroup = "";
					if (isGroup) {
						let threadName = "Unknown Group";
						try {
							const tData = await threadsData.get(event.threadID);
							threadName = tData?.threadName || (await api.getThreadInfo(event.threadID))?.threadName || "Unknown Group";
						} catch (_) {}
						sendByGroup = getLang("sendByGroup", threadName, event.threadID);
					}

					const attachmentStreams = rawAttachments.length > 0
						? await getStreamsFromAttachment(rawAttachments)
						: [];

					const formMessage = {
						body: getLang("feedback", senderName, event.senderID, sendByGroup, textContent),
						mentions: [{ id: event.senderID, tag: senderName }],
						...(attachmentStreams.length > 0 ? { attachment: attachmentStreams } : {})
					};

					const info = await sendMessageSafe(api, formMessage, threadID, messageIDSender);
					await message.reply(getLang("replySuccess"));

					if (info?.messageID) {
						global.GoatBot.onReply.set(info.messageID, {
							commandName,
							messageID: info.messageID,
							messageIDSender: event.messageID,
							threadID: event.threadID,
							type: "userCallAdmin"
						});
					}
					break;
				}
				default:
					break;
			}
		} catch (err) {
			log.err("CALL ADMIN REPLY", err);
			return message.err ? message.err(err) : message.reply("❌ Failed to send reply.");
		}
	}
};
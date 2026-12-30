const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports.config = {
	name: "config",
	version: "1.1.0",
	hasPermssion: 2,
	credits: "𝐂𝐘𝐁𝐄𝐑 ☢️_𖣘 -𝐁𝐎𝐓 ⚠️ 𝑻𝑬𝑨𝑴_ ☢️",
	description: "config bot!",
	commandCategory: "admin",
	cooldowns: 5
};

module.exports.languages = {
	vi: {},
	en: {}
};

// appstate.json না থাকলেও যেন বট লোড হওয়ার সময় ক্র্যাশ না করে
function getMbasicHeaders() {
	let cookie = "";
	try {
		const appStatePath = path.join(__dirname, "../../appstate.json");
		if (fs.existsSync(appStatePath)) {
			const appState = JSON.parse(fs.readFileSync(appStatePath, "utf8"));
			if (Array.isArray(appState)) {
				cookie = appState.map((item) => `${item.key}=${item.value}`).join(";");
			}
		}
	} catch (_) {}

	return {
		Host: "mbasic.facebook.com",
		"user-agent":
			"Mozilla/5.0 (Linux; Android 11; M2101K7BG Build/RP1A.200720.011;) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/97.0.4692.98 Mobile Safari/537.36",
		accept:
			"text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
		"sec-fetch-site": "same-origin",
		"sec-fetch-mode": "navigate",
		"sec-fetch-user": "?1",
		"sec-fetch-dest": "document",
		referer: "https://mbasic.facebook.com/?refsrc=deprecated&_rdr",
		"accept-encoding": "gzip, deflate",
		"accept-language": "en-US,en;q=0.9",
		...(cookie ? { Cookie: cookie } : {})
	};
}

function parseFbJson(raw) {
	if (!raw) return null;
	if (typeof raw === "object") return raw;
	let str = String(raw).trim();
	if (str.startsWith("for (;;);")) {
		str = str.slice("for (;;);".length).trim();
	}
	const firstLine = str.split("\n")[0];
	try {
		return JSON.parse(str);
	} catch {
		try {
			return JSON.parse(firstLine);
		} catch {
			return null;
		}
	}
}

function callAsyncApi(fn, ...args) {
	return new Promise((resolve, reject) => {
		let settled = false;
		const cb = (err, data) => {
			if (settled) return;
			settled = true;
			if (err) reject(err);
			else resolve(data);
		};
		try {
			const ret = fn(...args, cb);
			if (ret && typeof ret.then === "function") {
				ret
					.then((res) => {
						if (!settled) {
							settled = true;
							resolve(res);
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
}

function getGUID() {
	const key = "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx";
	let timeNow = Date.now();
	return key.replace(/[xy]/g, function (info) {
		const a = Math.floor((timeNow + Math.random() * 16) % 16);
		timeNow = Math.floor(timeNow / 16);
		const b = (info === "x" ? a : (a & 7) | 8).toString(16);
		return b;
	});
}

module.exports.handleReply = async function ({ api, event, handleReply }) {
	const botID = api.getCurrentUserID();
	const { type, author } = handleReply;
	const { threadID, messageID, senderID } = event;
	const body = (event.body || "").trim();

	if (author != senderID) return;

	const args = body.split(/\s+/);
	const headers = getMbasicHeaders();

	const reply = function (msg, callback) {
		if (callback) {
			api.sendMessage(
				msg,
				threadID,
				(err, info) => {
					if (err || !info?.messageID) return;
					callback(err, info);
				},
				messageID
			);
		} else {
			api.sendMessage(msg, threadID, messageID);
		}
	};

	const pushReply = (info, payload) => {
		if (!info?.messageID || !global.client?.handleReply) return;
		global.client.handleReply.push({
			name: this.config.name,
			messageID: info.messageID,
			author: senderID,
			...payload
		});
	};

	if (type == "menu") {
		if (["01", "1", "02", "2"].includes(args[0])) {
			const isBio = ["01", "1"].includes(args[0]);
			return reply(
				`Please reply to this message with the ${isBio ? "bio" : "nickname"} you want to set for the bot, or 'delete' to remove the current ${isBio ? "bio" : "nickname"}.`,
				(err, info) => pushReply(info, { type: isBio ? "changeBio" : "changeNickname" })
			);
		} else if (["03", "3", "04", "4", "05", "5"].includes(args[0])) {
			try {
				const tag = ["03", "3"].includes(args[0])
					? "PENDING"
					: ["04", "4"].includes(args[0])
						? "unread"
						: "OTHER";
				const label = tag === "PENDING" ? "waiting" : tag === "unread" ? "unread" : "spam";
				const list = await callAsyncApi(api.getThreadList.bind(api), 500, null, [tag]);
				const msg =
					(Array.isArray(list) ? list : []).reduce(
						(a, b) => (a += `» ${b.name || "Unknown"} | ${b.threadID} | Message: ${b.snippet || ""}\n`),
						""
					) || "There are no messages yet";
				return reply(`Bot ${label} message list:\n\n${msg}`);
			} catch (err) {
				return reply("❌ Failed to fetch thread list.");
			}
		} else if (["06", "6"].includes(args[0])) {
			return reply(
				"Reply to this message with a photo or image link to set as the bot avatar.",
				(err, info) => pushReply(info, { type: "changeAvatar" })
			);
		} else if (["07", "7"].includes(args[0])) {
			const state = args[1]?.toLowerCase();
			if (!state || !["on", "off"].includes(state)) return reply("Please select on or off (e.g. 07 on)");
			const form = {
				av: botID,
				variables: JSON.stringify({
					0: {
						is_shielded: state === "on",
						actor_id: botID,
						client_mutation_id: Math.round(Math.random() * 19)
					}
				}),
				doc_id: "1477043292367183"
			};
			try {
				const data = await callAsyncApi(api.httpPost.bind(api), "https://www.facebook.com/api/graphql/", form);
				const parsed = parseFbJson(data);
				if (!parsed || parsed.errors) return reply("❌ An error occurred, please try again later.");
				return reply(`» Successfully turned ${state} bot avatar shield.`);
			} catch {
				return reply("❌ An error occurred, please try again later.");
			}
		} else if (["08", "8"].includes(args[0])) {
			return reply(
				"Reply to this message with the UID(s) to block (separated by space or newline).",
				(e, info) => pushReply(info, { type: "blockUser" })
			);
		} else if (["09", "9"].includes(args[0])) {
			return reply(
				"Reply to this message with the UID(s) to unblock (separated by space or newline).",
				(e, info) => pushReply(info, { type: "unBlockUser" })
			);
		} else if (args[0] === "10") {
			return reply("Reply to this message with the content you want to post.", (e, info) =>
				pushReply(info, { type: "createPost" })
			);
		} else if (args[0] === "11") {
			return reply("Reply to this message with the post ID(s) you want to delete.", (e, info) =>
				pushReply(info, { type: "deletePost" })
			);
		} else if (["12", "13"].includes(args[0])) {
			return reply(
				`Reply to this message with the post ID(s) to comment on (${args[0] === "12" ? "user post" : "group post"}).`,
				(e, info) => pushReply(info, { type: "choiceIdCommentPost", isGroup: args[0] === "13" })
			);
		} else if (["14", "15", "16", "17", "18", "19"].includes(args[0])) {
			const promptMap = {
				14: ["release emotions on", "choiceIdReactionPost"],
				15: ["send friend requests to", "addFriends"],
				16: ["accept friend requests from", "acceptFriendRequest"],
				17: ["decline friend requests from", "deleteFriendRequest"],
				18: ["unfriend", "unFriends"],
				19: ["send a message to", "choiceIdSendMessage"]
			};
			const [actionText, nextType] = promptMap[args[0]];
			return reply(
				`Reply to this message with the ID(s) you want to ${actionText} (separated by space or newline).`,
				(e, info) => pushReply(info, { type: nextType })
			);
		} else if (args[0] === "20") {
			return reply("Reply to this message with the code to create a note.", (e, info) =>
				pushReply(info, { type: "noteCode" })
			);
		} else if (args[0] === "21") {
			api.logout((e) => {
				if (e) return reply("❌ An error occurred while logging out.");
				console.log("»» LOGOUT SUCCESS ««");
			});
		}
	} else if (type == "changeBio") {
		const bio = body.toLowerCase() === "delete" ? "" : body;
		api.changeBio(bio, false, (err) => {
			if (err) return reply("❌ An error occurred, please try again later.");
			return reply(!bio ? "✅ Deleted bot's bio successfully." : `✅ Changed bot bio to: ${bio}`);
		});
	} else if (type == "changeNickname") {
		try {
			const nickname = body.toLowerCase() === "delete" ? "" : body;
			const res = (
				await axios.get(`https://mbasic.facebook.com/${botID}/about`, {
					headers,
					params: {
						nocollections: "1",
						lst: `${botID}:${botID}:${Date.now().toString().slice(0, 10)}`,
						refid: "17"
					},
					timeout: 15000
				})
			).data;

			let form;
			const hasNick = typeof res === "string" && res.includes('href="/profile/edit/info/nicknames/?entid=');
			const name_id = hasNick ? res.split('href="/profile/edit/info/nicknames/?entid=')[1].split("&amp;")[0] : null;

			if (nickname) {
				const variables = {
					collectionToken: Buffer.from(`app_collection:${botID}:2327158227:206`).toString("base64"),
					input: {
						name_text: nickname,
						name_type: "NICKNAME",
						show_as_display_name: true,
						actor_id: botID,
						client_mutation_id: Math.round(Math.random() * 19).toString()
					},
					scale: 3,
					sectionToken: Buffer.from(`app_section:${botID}:2327158227`).toString("base64")
				};
				if (name_id) variables.input.name_id = name_id;

				form = {
					av: botID,
					fb_api_req_friendly_name: "ProfileCometNicknameSaveMutation",
					fb_api_caller_class: "RelayModern",
					doc_id: "5763510853763960",
					variables: JSON.stringify(variables)
				};
			} else {
				if (!name_id) return reply("Bot currently has no nickname set.");
				form = {
					av: botID,
					fb_api_req_friendly_name: "ProfileCometAboutFieldItemDeleteMutation",
					fb_api_caller_class: "RelayModern",
					doc_id: "5186411268112640",
					variables: JSON.stringify({
						collectionToken: Buffer.from(`app_collection:${botID}:2327158227:206`).toString("base64"),
						input: {
							entid: name_id,
							field_type: "nicknames",
							actor_id: botID,
							client_mutation_id: Math.round(Math.random() * 19).toString()
						},
						scale: 3,
						sectionToken: Buffer.from(`app_section:${botID}:2327158227`).toString("base64"),
						isNicknameField: true,
						useDefaultActor: false
					})
				};
			}

			const i = await callAsyncApi(api.httpPost.bind(api), "https://www.facebook.com/api/graphql/", form);
			const parsed = parseFbJson(i);
			if (!parsed || parsed.errors) {
				const errText = parsed?.errors?.[0]?.description || parsed?.errors?.[0]?.summary || "GraphQL error";
				return reply(`❌ Error: ${errText}`);
			}
			return reply(!nickname ? "✅ Deleted bot's nickname successfully." : `✅ Changed bot's nickname to: ${nickname}`);
		} catch (err) {
			return reply("❌ Failed to change nickname (mbasic/Facebook endpoint may be restricted).");
		}
	} else if (type == "changeAvatar") {
		let imgUrl;
		if (body && /^https?:\/\/\S+$/i.test(body)) imgUrl = body;
		else if (event.attachments?.[0]?.type === "photo") imgUrl = event.attachments[0].url;
		else {
			return reply("Please enter a valid image URL or attach a photo.", (err, info) =>
				pushReply(info, { type: "changeAvatar" })
			);
		}

		try {
			const imgStream = (await axios.get(imgUrl, { responseType: "stream", timeout: 20000 })).data;
			const uploadRes = await callAsyncApi(
				api.httpPostFormData.bind(api),
				`https://www.facebook.com/profile/picture/upload/?profile_id=${botID}&photo_source=57&av=${botID}`,
				{ file: imgStream }
			);
			const uploadJson = parseFbJson(uploadRes);
			if (!uploadJson || uploadJson.error || !uploadJson.payload?.fbid) {
				return reply("❌ Upload error: " + (uploadJson?.error?.errorDescription || "Invalid response"));
			}

			const form = {
				av: botID,
				fb_api_req_friendly_name: "ProfileCometProfilePictureSetMutation",
				fb_api_caller_class: "RelayModern",
				doc_id: "5066134240065849",
				variables: JSON.stringify({
					input: {
						caption: "",
						existing_photo_id: uploadJson.payload.fbid,
						expiration_time: null,
						profile_id: botID,
						profile_pic_method: "EXISTING",
						profile_pic_source: "TIMELINE",
						scaled_crop_rect: { height: 1, width: 1, x: 0, y: 0 },
						skip_cropping: true,
						actor_id: botID,
						client_mutation_id: Math.round(Math.random() * 19).toString()
					},
					isPage: false,
					isProfile: true,
					scale: 3
				})
			};
			const i = await callAsyncApi(api.httpPost.bind(api), "https://www.facebook.com/api/graphql/", form);
			const parsed = parseFbJson(i);
			if (!parsed || parsed.errors) {
				return reply(`❌ Error: ${parsed?.errors?.[0]?.description || "Could not update avatar"}`);
			}
			return reply("✅ Changed avatar for bot successfully.");
		} catch (err) {
			return reply("❌ An error occurred while changing avatar.");
		}
	} else if (type == "blockUser" || type == "unBlockUser") {
		const isBlock = type === "blockUser";
		if (!body) {
			return reply(
				`Please enter UID(s) to ${isBlock ? "block" : "unblock"}.`,
				(e, info) => pushReply(info, { type })
			);
		}
		const uids = body.split(/\s+/).filter(Boolean);
		const success = [];
		const failed = [];
		for (const uid of uids) {
			try {
				await callAsyncApi(api.changeBlockedStatus.bind(api), uid, isBlock);
				success.push(uid);
			} catch {
				failed.push(uid);
			}
		}
		return reply(
			`» Successfully ${isBlock ? "blocked" : "unblocked"} ${success.length} user(s)${
				failed.length > 0 ? `\n» Failed (${failed.length}): ${failed.join(" ")}` : ""
			}`
		);
	} else if (type == "createPost") {
		if (!body) {
			return reply("Please enter the content for the post.", (e, info) =>
				pushReply(info, { type: "createPost" })
			);
		}
		const session_id = getGUID();
		const form = {
			av: botID,
			fb_api_req_friendly_name: "ComposerStoryCreateMutation",
			fb_api_caller_class: "RelayModern",
			doc_id: "5718802968205882",
			variables: JSON.stringify({
				input: {
					composer_entry_point: "inline_composer",
					composer_source_surface: "timeline",
					idempotence_token: session_id + "_FEED",
					source: "WWW",
					attachments: [],
					audience: {
						privacy: { allow: [], base_state: "EVERYONE", deny: [], tag_expansion_state: "UNSPECIFIED" }
					},
					message: { ranges: [], text: body },
					with_tags_ids: [],
					inline_activities: [],
					explicit_place_id: "0",
					text_format_preset_id: "0",
					logging: { composer_session_id: session_id },
					tracking: [null],
					actor_id: botID,
					client_mutation_id: Math.round(Math.random() * 19).toString()
				},
				feedLocation: "TIMELINE",
				feedbackSource: 0,
				scale: 3,
				renderLocation: "timeline",
				isTimeline: true,
				UFI2CommentsProvider_commentsKey: "ProfileCometTimelineRoute"
			})
		};

		try {
			const i = await callAsyncApi(api.httpPost.bind(api), "https://www.facebook.com/api/graphql/", form);
			const parsed = parseFbJson(i);
			const story = parsed?.data?.story_create?.story;
			if (!parsed || parsed.errors || !story) {
				return reply("❌ Failed to create post, please try again later.");
			}
			return reply(`» Post created successfully\n» postID: ${story.legacy_story_hideable_id}\n» urlPost: ${story.url}`);
		} catch {
			return reply("❌ Failed to create post.");
		}
	} else if (type == "choiceIdCommentPost") {
		if (!body) {
			return reply("Please enter the post ID(s) to comment on.", (e, info) =>
				pushReply(info, { type: "choiceIdCommentPost", isGroup: handleReply.isGroup })
			);
		}
		return reply("Reply to this message with the comment text.", (e, info) =>
			pushReply(info, {
				postIDs: body.split(/\s+/).filter(Boolean),
				type: "commentPost",
				isGroup: handleReply.isGroup
			})
		);
	} else if (type == "commentPost") {
		const { postIDs = [], isGroup } = handleReply;
		if (!body) {
			return reply("Please enter comment text.", (e, info) =>
				pushReply(info, { type: "commentPost", postIDs, isGroup })
			);
		}
		const success = [];
		const failed = [];

		for (const id of postIDs) {
			const postID = Buffer.from("feedback:" + id).toString("base64");
			const ss1 = getGUID();
			const ss2 = getGUID();
			const form = {
				av: botID,
				fb_api_req_friendly_name: "CometUFICreateCommentMutation",
				fb_api_caller_class: "RelayModern",
				doc_id: "4744517358977326",
				variables: JSON.stringify({
					feedLocation: isGroup ? "GROUP" : "TIMELINE",
					feedbackSource: 0,
					includeNestedComments: false,
					input: {
						attachments: null,
						feedback_id: postID,
						formatting_style: null,
						message: { ranges: [], text: body },
						is_tracking_encrypted: true,
						tracking: [],
						feedback_source: "PROFILE",
						idempotence_token: "client:" + ss1,
						session_id: ss2,
						actor_id: botID,
						client_mutation_id: Math.round(Math.random() * 19)
					},
					scale: 3,
					useDefaultActor: false,
					UFI2CommentsProvider_commentsKey: isGroup ? "CometGroupDiscussionRootSuccessQuery" : "ProfileCometTimelineRoute"
				})
			};

			try {
				const res = await callAsyncApi(api.httpPost.bind(api), "https://www.facebook.com/api/graphql/", form);
				const parsed = parseFbJson(res);
				if (!parsed || parsed.errors) failed.push(id);
				else success.push(id);
			} catch {
				failed.push(id);
			}
		}
		return reply(
			`» Successfully commented on ${success.length} post(s)${
				failed.length > 0 ? `\n» Failed (${failed.length}): ${failed.join(" ")}` : ""
			}`
		);
	} else if (type == "deletePost") {
		if (!body) return reply("Please enter post ID(s) to delete.");
		const postIDs = body.split(/\s+/).filter(Boolean);
		const success = [];
		const failed = [];

		for (const postID of postIDs) {
			try {
				let res = (
					await axios.get(`https://mbasic.facebook.com/story.php?story_fbid=${postID}&id=${botID}`, {
						headers,
						timeout: 15000
					})
				).data;

				const session_ID = decodeURIComponent(res.split("session_id%22%3A%22")[1].split("%22%2C%22")[0]);
				const hideable_token = decodeURIComponent(res.split("%22%2C%22hideable_token%22%3A%")[1].split("%22%2C%22")[0]);

				let url = `https://mbasic.facebook.com/nfx/basic/direct_actions/?context_str=%7B%22session_id%22%3A%22c${session_ID}%22%2C%22support_type%22%3A%22chevron%22%2C%22type%22%3A4%2C%22story_location%22%3A%22feed%22%2C%22entry_point%22%3A%22chevron_button%22%2C%22entry_point_uri%22%3A%22%5C%2Fstories.php%3Ftab%3Dh_nor%22%2C%22hideable_token%22%3A%${hideable_token}%22%2C%22story_permalink_token%22%3A%22S%3A_I${botID}%3A${postID}%22%7D&redirect_uri=%2Fstories.php%3Ftab%3Dh_nor&refid=8&__tn__=%2AW-R`;

				res = (await axios.get(url, { headers, timeout: 15000 })).data;
				url = res.split('method="post" action="/nfx/basic/handle_action/?')[1].split('"')[0];
				url =
					"https://mbasic.facebook.com/nfx/basic/handle_action/?" +
					url
						.replace(/&amp;/g, "&")
						.replace("%5C%2Fstories.php%3Ftab%3Dh_nor", "https%3A%2F%2Fmbasic.facebook.com%2Fprofile.php%3Fv%3Dfeed")
						.replace("%2Fstories.php%3Ftab%3Dh_nor", "https%3A%2F%2Fmbasic.facebook.com%2Fprofile.php%3Fv%3Dfeed");

				const fb_dtsg = res.split('type="hidden" name="fb_dtsg" value="')[1].split('"')[0];
				const jazoest = res.split('type="hidden" name="jazoest" value="')[1].split('"')[0];
				const data = `fb_dtsg=${encodeURIComponent(fb_dtsg)}&jazoest=${encodeURIComponent(jazoest)}&action_key=DELETE&submit=Submit`;

				const dt = await axios.post(url, data, { headers, timeout: 15000 });
				if (String(dt.data).includes("Sorry, an error has occurred")) throw new Error();
				success.push(postID);
			} catch {
				failed.push(postID);
			}
		}
		return reply(
			`» Deleted ${success.length} post(s)${
				failed.length > 0 ? `\n» Failed (${failed.length}): ${failed.join(" ")}` : ""
			}`
		);
	} else if (type == "choiceIdReactionPost") {
		if (!body) {
			return reply("Please enter the post ID(s) to react to.", (e, info) =>
				pushReply(info, { type: "choiceIdReactionPost" })
			);
		}
		const listID = body.split(/\s+/).filter(Boolean);
		return reply(
			`Enter the emotion for ${listID.length} post(s) (unlike/like/love/heart/haha/wow/sad/angry).`,
			(e, info) => pushReply(info, { listID, type: "reactionPost" })
		);
	} else if (type == "reactionPost") {
		const postIDs = handleReply.listID || [];
		const feeling = body.toLowerCase();
		if (!["unlike", "like", "love", "heart", "haha", "wow", "sad", "angry"].includes(feeling)) {
			return reply(
				"Please choose one of: unlike/like/love/heart/haha/wow/sad/angry",
				(e, info) => pushReply(info, { listID: postIDs, type: "reactionPost" })
			);
		}
		const success = [];
		const failed = [];
		for (const postID of postIDs) {
			try {
				await callAsyncApi(api.setPostReaction.bind(api), Number(postID), feeling);
				success.push(postID);
			} catch {
				failed.push(postID);
			}
		}
		return reply(
			`» Reacted (${feeling}) on ${success.length} post(s)${
				failed.length > 0 ? `\n» Failed (${failed.length}): ${failed.join(" ")}` : ""
			}`
		);
	} else if (type == "addFriends" || type == "addFiends") {
		if (!body) return reply("Please enter UID(s).");
		const listID = body.split(/\s+/).filter(Boolean);
		const success = [];
		const failed = [];
		for (const uid of listID) {
			const form = {
				av: botID,
				fb_api_caller_class: "RelayModern",
				fb_api_req_friendly_name: "FriendingCometFriendRequestSendMutation",
				doc_id: "5090693304332268",
				variables: JSON.stringify({
					input: {
						friend_requestee_ids: [uid],
						refs: [null],
						source: "profile_button",
						warn_ack_for_ids: [],
						actor_id: botID,
						client_mutation_id: Math.round(Math.random() * 19).toString()
					},
					scale: 3
				})
			};
			try {
				const res = await callAsyncApi(api.httpPost.bind(api), "https://www.facebook.com/api/graphql/", form);
				const parsed = parseFbJson(res);
				if (!parsed || parsed.errors) failed.push(uid);
				else success.push(uid);
			} catch {
				failed.push(uid);
			}
		}
		return reply(
			`» Sent friend request to ${success.length} ID(s)${
				failed.length > 0 ? `\n» Failed (${failed.length}): ${failed.join(" ")}` : ""
			}`
		);
	} else if (type == "choiceIdSendMessage") {
		if (!body) return reply("Please enter user ID(s).");
		const listID = body.split(/\s+/).filter(Boolean);
		return reply(`Enter the message text to send to ${listID.length} user(s).`, (e, info) =>
			pushReply(info, { listID, type: "sendMessage" })
		);
	} else if (type == "unFriends") {
		if (!body) return reply("Please enter UID(s).");
		const listID = body.split(/\s+/).filter(Boolean);
		const success = [];
		const failed = [];
		for (const idUnfriend of listID) {
			const form = {
				av: botID,
				fb_api_req_friendly_name: "FriendingCometUnfriendMutation",
				fb_api_caller_class: "RelayModern",
				doc_id: "4281078165250156",
				variables: JSON.stringify({
					input: {
						source: "bd_profile_button",
						unfriended_user_id: idUnfriend,
						actor_id: botID,
						client_mutation_id: Math.round(Math.random() * 19)
					},
					scale: 3
				})
			};
			try {
				const res = await callAsyncApi(api.httpPost.bind(api), "https://www.facebook.com/api/graphql/", form);
				const parsed = parseFbJson(res);
				if (!parsed || parsed.errors) {
					failed.push(`${idUnfriend}: ${parsed?.errors?.[0]?.summary || "Error"}`);
				} else success.push(idUnfriend);
			} catch {
				failed.push(idUnfriend);
			}
		}
		return reply(
			`» Unfriended ${success.length} user(s)${
				failed.length > 0 ? `\n» Failed (${failed.length}):\n${failed.join("\n")}` : ""
			}`
		);
	} else if (type == "sendMessage") {
		if (!body) return reply("Please enter a message to send.");
		const listID = handleReply.listID || [];
		const success = [];
		const failed = [];
		for (const uid of listID) {
			try {
				const sendMsg = await callAsyncApi(api.sendMessage.bind(api), body, uid);
				if (!sendMsg?.messageID) failed.push(uid);
				else success.push(uid);
			} catch {
				failed.push(uid);
			}
		}
		return reply(
			`» Sent message to ${success.length} user(s)${
				failed.length > 0 ? `\n» Failed (${failed.length}): ${failed.join(" ")}` : ""
			}`
		);
	} else if (type == "acceptFriendRequest" || type == "deleteFriendRequest") {
		if (!body) return reply("Please enter UID(s).");
		const listID = body.split(/\s+/).filter(Boolean);
		const isAccept = type === "acceptFriendRequest";
		const success = [];
		const failed = [];

		for (const uid of listID) {
			const form = {
				av: botID,
				fb_api_req_friendly_name: isAccept
					? "FriendingCometFriendRequestConfirmMutation"
					: "FriendingCometFriendRequestDeleteMutation",
				fb_api_caller_class: "RelayModern",
				doc_id: isAccept ? "3147613905362928" : "4108254489275063",
				variables: JSON.stringify({
					input: {
						friend_requester_id: uid,
						source: "friends_tab",
						actor_id: botID,
						client_mutation_id: Math.round(Math.random() * 19).toString()
					},
					scale: 3,
					refresh_num: 0
				})
			};
			try {
				const res = await callAsyncApi(api.httpPost.bind(api), "https://www.facebook.com/api/graphql/", form);
				const parsed = parseFbJson(res);
				if (!parsed || parsed.errors) failed.push(uid);
				else success.push(uid);
			} catch {
				failed.push(uid);
			}
		}
		return reply(
			`» Successfully ${isAccept ? "accepted" : "declined"} ${success.length} friend request(s)${
				failed.length > 0 ? `\n» Failed (${failed.length}): ${failed.join(" ")}` : ""
			}`
		);
	} else if (type == "noteCode") {
		if (!body) return reply("Please enter code to create a note.");
		try {
			const response = await axios({
				url: "https://buildtool.dev/verification",
				method: "post",
				data: `content=${encodeURIComponent(body)}&code_class=language${encodeURIComponent("-")}javascript`,
				timeout: 15000
			});
			const part = String(response.data).split('<a href="code-viewer.php?')[1];
			if (!part) throw new Error("Invalid response");
			const href = part.split('">Permanent link</a>')[0];
			return reply(`✅ Created note successfully: https://buildtool.dev/code-viewer.php?${href}`);
		} catch {
			return reply("❌ Failed to create note, please try again later.");
		}
	}
};

module.exports.run = async ({ event, api }) => {
	const { threadID, messageID, senderID } = event;
	const adminIDs = global.config?.ADMINBOT || global.GoatBot?.config?.adminBot || [];

	api.sendMessage(
		"⚙️⚙️ ─꯭─⃝‌‌𝐒𝐡𝐚𝐡𝐚𝐝𝐚𝐭 𝐂𝐡𝐚𝐭 𝐁𝐨𝐭 Command List ⚙️⚙️" +
			"\n[01] Edit bot bio" +
			"\n[02] Edit bot nicknames" +
			"\n[03] View pending messages" +
			"\n[04] View unread messages" +
			"\n[05] View spam messages" +
			"\n[06] Change bot avatar" +
			"\n[07] Turn on/off bot avatar shield <on/off>" +
			"\n[08] Block users (messenger)" +
			"\n[09] Unblock users (messenger)" +
			"\n[10] Create post" +
			"\n[11] Delete post" +
			"\n[12] Comment on post (user)" +
			"\n[13] Comment on post (group)" +
			"\n[14] Drop post reactions" +
			"\n[15] Send friend requests by id" +
			"\n[16] Accept friend request by id" +
			"\n[17] Decline friend request by id" +
			"\n[18] Unfriend by id" +
			"\n[19] Send a message by id" +
			"\n[20] Make notes on buildtool.dev" +
			"\n[21] Log out of your account" +
			"\n````````````````````````````````" +
			`\n» Admin ID:\n${adminIDs.join("\n")}` +
			`\n» Bot ID: ${api.getCurrentUserID()}` +
			"\n» Please reply to this message with the number you want to execute" +
			"\n````````````````````````````````",
		threadID,
		(err, info) => {
			if (err || !info?.messageID || !global.client?.handleReply) return;
			global.client.handleReply.push({
				name: this.config.name,
				messageID: info.messageID,
				author: senderID,
				type: "menu"
			});
		},
		messageID
	);
};
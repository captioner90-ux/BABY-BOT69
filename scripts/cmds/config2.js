const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const os = require("os");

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

// GoatBot-এর account.txt অথবা appstate.json থেকে সেফলি কুকি লোড করা
function getMbasicHeaders(api) {
	let cookie = "";
	try {
		if (typeof api?.getAppState === "function") {
			const appState = api.getAppState();
			if (Array.isArray(appState)) {
				cookie = appState.map((item) => `${item.key}=${item.value}`).join(";");
			}
		}
		if (!cookie) {
			const candidates = [
				path.join(__dirname, "../../account.txt"),
				path.join(__dirname, "../../appstate.json")
			];
			for (const filePath of candidates) {
				if (fs.existsSync(filePath)) {
					const appState = JSON.parse(fs.readFileSync(filePath, "utf8"));
					if (Array.isArray(appState)) {
						cookie = appState.map((item) => `${item.key}=${item.value}`).join(";");
						break;
					}
				}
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

module.exports = {
	config: {
		name: "config2",
		version: "1.2.0",
		author: "ryuko | fixed by Milon",
		countDown: 5,
		role: 2, // Bot Admin / Owner Only (GoatBot v2 standard)
		shortDescription: "Bot account configuration and management",
		description: "Bot account configuration and management",
		category: "owner",
		guide: "{pn}"
	},

	onStart: async function ({ api, event, commandName }) {
		const { threadID, messageID, senderID } = event;
		const cmdName = commandName || "config2";

		const msg =
			"⚙️ BOT CONFIGURATION MENU\n" +
			"\n01. Edit Bio" +
			"\n02. Edit Nickname" +
			"\n03. Pending Messages" +
			"\n04. Unread Messages" +
			"\n05. Spam Messages" +
			"\n06. Change Avatar" +
			"\n07. Avatar Shield (on/off)" +
			"\n08. Block User" +
			"\n09. Unblock User" +
			"\n10. Create Post" +
			"\n11. Delete Post" +
			"\n12. Comment Post (User)" +
			"\n13. Comment Post (Group)" +
			"\n14. Drop Feelings" +
			"\n15. Add Friend" +
			"\n16. Accept Friend Request" +
			"\n17. Decline Friend Request" +
			"\n18. Unfriend UID" +
			"\n19. Send Message via UID" +
			"\n20. Note Code (buildtool.dev)" +
			"\n21. Logout Account" +
			"\n\nReply to this message with a number to choose.";

		return api.sendMessage(
			msg,
			threadID,
			(err, info) => {
				if (err || !info?.messageID) return;
				global.GoatBot.onReply.set(info.messageID, {
					commandName: cmdName,
					messageID: info.messageID,
					author: senderID,
					type: "menu"
				});
			},
			messageID
		);
	},

	onReply: async function ({ api, event, Reply, commandName }) {
		const { threadID, messageID, senderID } = event;
		const { type, author } = Reply;
		const botID = api.getCurrentUserID();
		const cmdName = commandName || "config2";

		if (senderID != author || senderID == botID) return;

		const body = (event.body || "").trim();
		const args = body.split(/\s+/);
		const headers = getMbasicHeaders(api);

		const reply = (text, nextType = null, extraData = {}) => {
			api.sendMessage(
				text,
				threadID,
				(err, info) => {
					if (err || !info?.messageID || !nextType) return;
					global.GoatBot.onReply.set(info.messageID, {
						commandName: cmdName,
						messageID: info.messageID,
						author: senderID,
						type: nextType,
						...extraData
					});
				},
				messageID
			);
		};

		// --- MENU HANDLING ---
		if (type == "menu") {
			const choice = args[0];

			if (["1", "01"].includes(choice)) {
				return reply("Reply with the BIO content or 'delete' to remove bio.", "changeBio");
			} else if (["2", "02"].includes(choice)) {
				return reply("Reply with the NICKNAME or 'delete' to remove nickname.", "changeNickname");
			} else if (["3", "03", "4", "04", "5", "05"].includes(choice)) {
				try {
					const tag = ["3", "03"].includes(choice)
						? "PENDING"
						: ["4", "04"].includes(choice)
							? "unread"
							: "OTHER";
					const title = tag === "PENDING" ? "Pending" : tag === "unread" ? "Unread" : "Spam";
					const list = await callAsyncApi(api.getThreadList.bind(api), 50, null, [tag]);
					const txt =
						(Array.isArray(list) ? list : [])
							.map((t) => `• ${t.name || "Unknown"} | ${t.threadID}\n  Msg: ${t.snippet || "(No text)"}`)
							.join("\n\n") || `No ${title.toLowerCase()} messages.`;
					return reply(`📩 ${title} List:\n\n${txt}`);
				} catch {
					return reply("❌ Failed to fetch thread list.");
				}
			} else if (["6", "06"].includes(choice)) {
				return reply("Reply with an image or image URL to change avatar.", "changeAvatar");
			} else if (["7", "07"].includes(choice)) {
				const state = args[1]?.toLowerCase();
				if (state && ["on", "off"].includes(state)) {
					return await handleAvatarShield(api, botID, state, reply);
				}
				return reply("Reply with 'on' or 'off' to set bot avatar shield.", "avatarShield");
			} else if (["8", "08"].includes(choice)) {
				return reply("Reply with UID(s) to block (separated by space or newline).", "blockUser");
			} else if (["9", "09"].includes(choice)) {
				return reply("Reply with UID(s) to unblock (separated by space or newline).", "unBlockUser");
			} else if (choice === "10") {
				return reply("Reply with the content for your post.", "createPost");
			} else if (choice === "11") {
				return reply("Reply with the post ID(s) to delete.", "deletePost");
			} else if (["12", "13"].includes(choice)) {
				return reply(
					`Reply with the post ID(s) to comment on (${choice === "12" ? "User Post" : "Group Post"}).`,
					"choiceIdCommentPost",
					{ isGroup: choice === "13" }
				);
			} else if (choice === "14") {
				return reply("Reply with the post ID(s) to react to.", "choiceIdReactionPost");
			} else if (choice === "15") {
				return reply("Reply with the UID(s) to send friend request.", "addFriends");
			} else if (choice === "16") {
				return reply("Reply with the UID(s) to accept friend request.", "acceptFriendRequest");
			} else if (choice === "17") {
				return reply("Reply with the UID(s) to decline friend request.", "deleteFriendRequest");
			} else if (choice === "18") {
				return reply("Reply with the UID(s) to unfriend.", "unFriends");
			} else if (choice === "19") {
				return reply("Reply with the UID(s) to send a message.", "choiceIdSendMessage");
			} else if (choice === "20") {
				return reply("Reply with the code you want to upload to buildtool.dev.", "noteCode");
			} else if (choice === "21") {
				return api.sendMessage("Logging out...", threadID, () => {
					api.logout(() => {});
				});
			} else {
				return reply("❌ Invalid option. Reply with a number between 01 and 21.");
			}
		}

		// --- 01. BIO CHANGE ---
		else if (type == "changeBio") {
			if (!body) return reply("❌ Please enter bio text or 'delete'.", "changeBio");
			const bio = body.toLowerCase() === "delete" ? "" : body;
			api.changeBio(bio, false, (err) => {
				if (err) return reply("❌ Error changing bio.");
				return reply(`✅ Bio ${!bio ? "deleted" : "updated to: " + bio} successfully.`);
			});
		}

		// --- 02. NICKNAME CHANGE ---
		else if (type == "changeNickname") {
			if (!body) return reply("❌ Please enter nickname or 'delete'.", "changeNickname");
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

				const hasNick = typeof res === "string" && res.includes('href="/profile/edit/info/nicknames/?entid=');
				const name_id = hasNick ? res.split('href="/profile/edit/info/nicknames/?entid=')[1].split("&amp;")[0] : null;

				let form;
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
					return reply(`❌ Failed: ${parsed?.errors?.[0]?.description || parsed?.errors?.[0]?.summary || "GraphQL error"}`);
				}
				return reply(`✅ Nickname ${!nickname ? "deleted" : "updated to: " + nickname} successfully.`);
			} catch {
				return reply("❌ Failed to change nickname (mbasic/Facebook endpoint may be restricted).");
			}
		}

		// --- 06. AVATAR CHANGE ---
		else if (type == "changeAvatar") {
			let imgUrl = event.attachments?.[0]?.type === "photo" ? event.attachments[0].url : null;
			if (!imgUrl && /^https?:\/\/\S+$/i.test(body)) imgUrl = body;
			if (!imgUrl) return reply("❌ Please provide a valid image or image URL.", "changeAvatar");

			let tempFilePath = null;
			try {
				const res = await axios.get(imgUrl, { responseType: "arraybuffer", timeout: 20000 });
				tempFilePath = path.join(os.tmpdir(), `avatar_${Date.now()}.png`);
				fs.writeFileSync(tempFilePath, Buffer.from(res.data));

				if (typeof api.changeAvatar === "function") {
					await callAsyncApi(api.changeAvatar.bind(api), fs.createReadStream(tempFilePath), "");
					return reply("✅ Avatar updated successfully!");
				}

				// Fallback GraphQL upload যদি fca-তে api.changeAvatar না থাকে
				const uploadRes = await callAsyncApi(
					api.httpPostFormData.bind(api),
					`https://www.facebook.com/profile/picture/upload/?profile_id=${botID}&photo_source=57&av=${botID}`,
					{ file: fs.createReadStream(tempFilePath) }
				);
				const uploadJson = parseFbJson(uploadRes);
				if (!uploadJson || uploadJson.error || !uploadJson.payload?.fbid) {
					return reply("❌ Avatar upload failed.");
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
				if (!parsed || parsed.errors) return reply("❌ Avatar change failed.");
				return reply("✅ Avatar updated successfully!");
			} catch {
				return reply("❌ Error fetching or uploading image.");
			} finally {
				if (tempFilePath && fs.existsSync(tempFilePath)) {
					try {
						fs.unlinkSync(tempFilePath);
					} catch (_) {}
				}
			}
		}

		// --- 07. AVATAR SHIELD ---
		else if (type == "avatarShield") {
			const state = body.toLowerCase();
			if (!["on", "off"].includes(state)) {
				return reply("❌ Please reply with 'on' or 'off'.", "avatarShield");
			}
			return await handleAvatarShield(api, botID, state, reply);
		}

		// --- 08 & 09. BLOCK / UNBLOCK USER ---
		else if (type == "blockUser" || type == "unBlockUser") {
			const isBlock = type === "blockUser";
			if (!body) return reply(`❌ Please enter UID(s) to ${isBlock ? "block" : "unblock"}.`, type);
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
				`✅ Successfully ${isBlock ? "blocked" : "unblocked"} ${success.length} user(s)${
					failed.length > 0 ? `\n❌ Failed (${failed.length}): ${failed.join(" ")}` : ""
				}`
			);
		}

		// --- 10. CREATE POST ---
		else if (type == "createPost") {
			if (!body) return reply("❌ Please enter post content.", "createPost");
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
						client_mutation_id: "1"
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
				const data = parseFbJson(i);
				const story = data?.data?.story_create?.story;
				if (!data || data.errors || !story) return reply("❌ Post failed.");
				return reply(`✅ Post created!\n🆔 ID: ${story.legacy_story_hideable_id}\n🔗 Link: ${story.url}`);
			} catch {
				return reply("❌ Post failed.");
			}
		}

		// --- 11. DELETE POST ---
		else if (type == "deletePost") {
			if (!body) return reply("❌ Please enter post ID(s) to delete.", "deletePost");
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
				`✅ Deleted ${success.length} post(s)${
					failed.length > 0 ? `\n❌ Failed (${failed.length}): ${failed.join(" ")}` : ""
				}`
			);
		}

		// --- 12 & 13. COMMENT POST ---
		else if (type == "choiceIdCommentPost") {
			if (!body) return reply("❌ Please enter post ID(s).", "choiceIdCommentPost", { isGroup: Reply.isGroup });
			return reply("Reply with the comment text.", "commentPost", {
				postIDs: body.split(/\s+/).filter(Boolean),
				isGroup: Reply.isGroup
			});
		} else if (type == "commentPost") {
			const { postIDs = [], isGroup } = Reply;
			if (!body) return reply("❌ Please enter comment text.", "commentPost", { postIDs, isGroup });
			const success = [];
			const failed = [];
			for (const id of postIDs) {
				const postID = Buffer.from("feedback:" + id).toString("base64");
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
							idempotence_token: "client:" + getGUID(),
							session_id: getGUID(),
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
				`✅ Commented on ${success.length} post(s)${
					failed.length > 0 ? `\n❌ Failed (${failed.length}): ${failed.join(" ")}` : ""
				}`
			);
		}

		// --- 14. REACTION POST ---
		else if (type == "choiceIdReactionPost") {
			if (!body) return reply("❌ Please enter post ID(s).", "choiceIdReactionPost");
			const listID = body.split(/\s+/).filter(Boolean);
			return reply(
				`Choose emotion for ${listID.length} post(s): unlike / like / love / heart / haha / wow / sad / angry`,
				"reactionPost",
				{ listID }
			);
		} else if (type == "reactionPost") {
			const postIDs = Reply.listID || [];
			const feeling = body.toLowerCase();
			if (!["unlike", "like", "love", "heart", "haha", "wow", "sad", "angry"].includes(feeling)) {
				return reply("❌ Invalid emotion! Choose: unlike/like/love/heart/haha/wow/sad/angry", "reactionPost", {
					listID: postIDs
				});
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
				`✅ Reacted (${feeling}) on ${success.length} post(s)${
					failed.length > 0 ? `\n❌ Failed (${failed.length}): ${failed.join(" ")}` : ""
				}`
			);
		}

		// --- 15. ADD FRIEND ---
		else if (type == "addFriends") {
			if (!body) return reply("❌ Please enter UID(s).", "addFriends");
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
				`✅ Sent friend request to ${success.length} ID(s)${
					failed.length > 0 ? `\n❌ Failed (${failed.length}): ${failed.join(" ")}` : ""
				}`
			);
		}

		// --- 16 & 17. ACCEPT / DECLINE FRIEND REQUEST ---
		else if (type == "acceptFriendRequest" || type == "deleteFriendRequest") {
			if (!body) return reply("❌ Please enter UID(s).", type);
			const isAccept = type === "acceptFriendRequest";
			const listID = body.split(/\s+/).filter(Boolean);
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
				`✅ ${isAccept ? "Accepted" : "Declined"} ${success.length} friend request(s)${
					failed.length > 0 ? `\n❌ Failed (${failed.length}): ${failed.join(" ")}` : ""
				}`
			);
		}

		// --- 18. UNFRIEND ---
		else if (type == "unFriends") {
			if (!body) return reply("❌ Please enter UID(s).", "unFriends");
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
					if (!parsed || parsed.errors) failed.push(idUnfriend);
					else success.push(idUnfriend);
				} catch {
					failed.push(idUnfriend);
				}
			}
			return reply(
				`✅ Unfriended ${success.length} user(s)${
					failed.length > 0 ? `\n❌ Failed (${failed.length}): ${failed.join(" ")}` : ""
				}`
			);
		}

		// --- 19. SEND MESSAGE VIA UID ---
		else if (type == "choiceIdSendMessage") {
			if (!body) return reply("❌ Please enter UID(s).", "choiceIdSendMessage");
			const listID = body.split(/\s+/).filter(Boolean);
			return reply(`Enter the message text to send to ${listID.length} user(s).`, "sendMessage", { listID });
		} else if (type == "sendMessage") {
			if (!body) return reply("❌ Please enter message text.", "sendMessage", { listID: Reply.listID });
			const listID = Reply.listID || [];
			const success = [];
			const failed = [];
			for (const uid of listID) {
				try {
					const info = await callAsyncApi(api.sendMessage.bind(api), body, uid);
					if (info?.messageID) success.push(uid);
					else failed.push(uid);
				} catch {
					failed.push(uid);
				}
			}
			return reply(
				`✅ Sent message to ${success.length} user(s)${
					failed.length > 0 ? `\n❌ Failed (${failed.length}): ${failed.join(" ")}` : ""
				}`
			);
		}

		// --- 20. NOTE CODE ---
		else if (type == "noteCode") {
			if (!body) return reply("❌ Please enter code to create a note.", "noteCode");
			try {
				const response = await axios({
					url: "https://buildtool.dev/verification",
					method: "post",
					data: `content=${encodeURIComponent(body)}&code_class=language-javascript`,
					timeout: 15000
				});
				const part = String(response.data).split('<a href="code-viewer.php?')[1];
				if (!part) throw new Error();
				const href = part.split('">Permanent link</a>')[0];
				return reply(`✅ Note created: https://buildtool.dev/code-viewer.php?${href}`);
			} catch {
				return reply("❌ Failed to create note.");
			}
		}
	}
};

async function handleAvatarShield(api, botID, state, reply) {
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
		if (!parsed || parsed.errors) return reply("❌ Failed to update avatar shield.");
		return reply(`✅ Avatar shield turned ${state.toUpperCase()} successfully.`);
	} catch {
		return reply("❌ Failed to update avatar shield.");
	}
}
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  FieldPath,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";

const PROJECT_ID = "demo-socialmedfun";
const ALICE = "alice";
const BOB = "bob";
const CAROL = "carol";

let testEnvironment;

before(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: await readFile(new URL("../firestore.rules", import.meta.url), "utf8"),
    },
  });
});

after(async () => {
  await testEnvironment?.cleanup();
});

beforeEach(async () => {
  await testEnvironment.clearFirestore();
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all(
      [ALICE, BOB, CAROL].map((uid) =>
        setDoc(doc(db, "users", uid), userDocument(uid)),
      ),
    );
  });
});

function userDocument(uid, overrides = {}) {
  return {
    uid,
    username: uid,
    name: uid[0].toUpperCase() + uid.slice(1),
    followers: [],
    following: [],
    followersCount: 0,
    followingCount: 0,
    ...overrides,
  };
}

function userDb(uid) {
  return testEnvironment.authenticatedContext(uid).firestore();
}

function notificationDocument(actorId) {
  return {
    actorId,
    user: actorId,
    action: "started following you",
    type: "follow",
    read: false,
    createdAt: serverTimestamp(),
  };
}

// Mirrors followService.js: allocate the notification reference before the
// transaction, read both user docs, update both arrays/counts, and set the
// notification in that same transaction.
async function runFollowTransaction(actorId, targetId) {
  const db = userDb(actorId);
  const actorRef = doc(db, "users", actorId);
  const targetRef = doc(db, "users", targetId);
  const notificationRef = doc(collection(db, "users", targetId, "notifications"));

  return runTransaction(db, async (transaction) => {
    const actorSnapshot = await transaction.get(actorRef);
    const targetSnapshot = await transaction.get(targetRef);
    if (!actorSnapshot.exists() || !targetSnapshot.exists()) {
      throw new Error("One or both user documents do not exist!");
    }

    const actorData = actorSnapshot.data();
    const targetData = targetSnapshot.data();
    const following = actorData.following || [];
    const followers = targetData.followers || [];
    if (following.includes(targetId)) throw new Error("Already following this user");

    following.push(targetId);
    followers.push(actorId);
    transaction.update(actorRef, {
      following,
      followingCount: following.length,
    });
    transaction.update(targetRef, {
      followers,
      followersCount: followers.length,
    });

    const notification = {
      actorId,
      user: actorData.username || actorData.name || "Someone",
      action: "started following you",
      type: "follow",
      read: false,
      createdAt: serverTimestamp(),
    };
    const avatar = actorData.profileImage || actorData.avatar;
    if (avatar) notification.avatar = avatar;
    transaction.set(notificationRef, notification);
  });
}

// Mirrors unfollowService's current transaction structure: read both user
// docs, filter the reciprocal IDs, and update both relationship arrays/counts.
async function runUnfollowTransaction(actorId, targetId) {
  const db = userDb(actorId);
  const actorRef = doc(db, "users", actorId);
  const targetRef = doc(db, "users", targetId);

  return runTransaction(db, async (transaction) => {
    const actorSnapshot = await transaction.get(actorRef);
    const targetSnapshot = await transaction.get(targetRef);
    if (!actorSnapshot.exists() || !targetSnapshot.exists()) {
      throw new Error("One or both user documents do not exist!");
    }

    const following = actorSnapshot.data().following || [];
    const followers = targetSnapshot.data().followers || [];
    if (!following.includes(targetId)) throw new Error("Not currently following this user");

    const nextFollowing = following.filter((id) => id !== targetId);
    const nextFollowers = followers.filter((id) => id !== actorId);
    transaction.update(actorRef, {
      following: nextFollowing,
      followingCount: Math.max(0, nextFollowing.length),
    });
    transaction.update(targetRef, {
      followers: nextFollowers,
      followersCount: Math.max(0, nextFollowers.length),
    });
  });
}

async function seedRelationship(actorId, targetId) {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await updateDoc(doc(db, "users", actorId), {
      following: [targetId],
      followingCount: 1,
    });
    await updateDoc(doc(db, "users", targetId), {
      followers: [actorId],
      followersCount: 1,
    });
  });
}

test("application-shaped follow transaction updates both docs and creates one notification", async () => {
  await assertSucceeds(runFollowTransaction(ALICE, BOB));

  const db = userDb(ALICE);
  const [actorSnapshot, targetSnapshot] = await Promise.all([
    getDoc(doc(db, "users", ALICE)),
    getDoc(doc(db, "users", BOB)),
  ]);
  assert.deepEqual(actorSnapshot.data().following, [BOB]);
  assert.equal(actorSnapshot.data().followingCount, 1);
  assert.deepEqual(targetSnapshot.data().followers, [ALICE]);
  assert.equal(targetSnapshot.data().followersCount, 1);

  const notifications = await getDocs(
    collection(userDb(BOB), "users", BOB, "notifications"),
  );
  assert.equal(notifications.size, 1);
  assert.equal(notifications.docs[0].data().actorId, ALICE);
});

test("follow transaction accepts complete profiles with unchanged legacy fields", async () => {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await updateDoc(doc(db, "users", ALICE), {
      email: "alice@example.test",
      profileImage: "https://example.test/alice.png",
      legacyProfileFlag: true,
    });
    await updateDoc(doc(db, "users", BOB), {
      email: "bob@example.test",
      legacyProfileFlag: true,
    });
  });

  await assertSucceeds(runFollowTransaction(ALICE, BOB));

  const db = userDb(ALICE);
  const [actorSnapshot, targetSnapshot, notifications] = await Promise.all([
    getDoc(doc(db, "users", ALICE)),
    getDoc(doc(db, "users", BOB)),
    getDocs(collection(userDb(BOB), "users", BOB, "notifications")),
  ]);
  assert.deepEqual(actorSnapshot.data().following, [BOB]);
  assert.equal(actorSnapshot.data().followingCount, 1);
  assert.equal(actorSnapshot.data().legacyProfileFlag, true);
  assert.deepEqual(targetSnapshot.data().followers, [ALICE]);
  assert.equal(targetSnapshot.data().followersCount, 1);
  assert.equal(targetSnapshot.data().legacyProfileFlag, true);
  assert.equal(notifications.size, 1);
  assert.equal(notifications.docs[0].data().actorId, ALICE);
  assert.equal(notifications.docs[0].data().avatar, "https://example.test/alice.png");
});

test("application-shaped unfollow transaction removes both reciprocal entries", async () => {
  await seedRelationship(ALICE, BOB);
  await assertSucceeds(runUnfollowTransaction(ALICE, BOB));

  const db = userDb(ALICE);
  const [actorSnapshot, targetSnapshot] = await Promise.all([
    getDoc(doc(db, "users", ALICE)),
    getDoc(doc(db, "users", BOB)),
  ]);
  assert.deepEqual(actorSnapshot.data().following, []);
  assert.equal(actorSnapshot.data().followingCount, 0);
  assert.deepEqual(targetSnapshot.data().followers, []);
  assert.equal(targetSnapshot.data().followersCount, 0);
});

test("duplicate application follow is denied and leaves one relationship and notification", async () => {
  const attempts = await Promise.allSettled([
    runFollowTransaction(ALICE, BOB),
    runFollowTransaction(ALICE, BOB),
  ]);
  assert.equal(attempts.filter((attempt) => attempt.status === "fulfilled").length, 1);
  assert.equal(attempts.filter((attempt) => attempt.status === "rejected").length, 1);

  const db = userDb(ALICE);
  const [actorSnapshot, targetSnapshot, notifications] = await Promise.all([
    getDoc(doc(db, "users", ALICE)),
    getDoc(doc(db, "users", BOB)),
    getDocs(collection(userDb(BOB), "users", BOB, "notifications")),
  ]);
  assert.deepEqual(actorSnapshot.data().following, [BOB]);
  assert.deepEqual(targetSnapshot.data().followers, [ALICE]);
  assert.equal(notifications.size, 1);
});

test("owner cannot directly change their own followers array", async () => {
  await assertFails(updateDoc(doc(userDb(ALICE), "users", ALICE), {
    followers: [BOB],
    followersCount: 1,
  }));
});

test("owner cannot directly change their own following array", async () => {
  await assertFails(updateDoc(doc(userDb(ALICE), "users", ALICE), {
    following: [BOB],
    followingCount: 1,
  }));
});

test("owner cannot forge either relationship count", async () => {
  const db = userDb(ALICE);
  await assertFails(updateDoc(doc(db, "users", ALICE), { followersCount: 7 }));
  await assertFails(updateDoc(doc(db, "users", ALICE), { followingCount: 7 }));
});

test("one-sided following change is denied", async () => {
  const db = userDb(ALICE);
  const batch = writeBatch(db);
  batch.update(doc(db, "users", ALICE), {
    following: [BOB],
    followingCount: 1,
  });
  await assertFails(batch.commit());
});

test("one-sided follower change is denied", async () => {
  const db = userDb(ALICE);
  const batch = writeBatch(db);
  batch.update(doc(db, "users", BOB), {
    followers: [ALICE],
    followersCount: 1,
  });
  await assertFails(batch.commit());
});

test("self-follow is denied by the rules", async () => {
  await assertFails(updateDoc(doc(userDb(ALICE), "users", ALICE), {
    following: [ALICE],
    followingCount: 1,
  }));
});

test("duplicate relationship IDs are denied", async () => {
  const db = userDb(ALICE);
  const batch = writeBatch(db);
  batch.update(doc(db, "users", ALICE), {
    following: [BOB, BOB],
    followingCount: 2,
  });
  batch.update(doc(db, "users", BOB), {
    followers: [ALICE],
    followersCount: 1,
  });
  await assertFails(batch.commit());
});

test("invalid relationship counts are denied in a reciprocal write", async () => {
  const db = userDb(ALICE);
  const batch = writeBatch(db);
  batch.update(doc(db, "users", ALICE), {
    following: [BOB],
    followingCount: 2,
  });
  batch.update(doc(db, "users", BOB), {
    followers: [ALICE],
    followersCount: 1,
  });
  await assertFails(batch.commit());
});

test("non-integer relationship counts are denied in a reciprocal write", async () => {
  const db = userDb(ALICE);
  const batch = writeBatch(db);
  batch.update(doc(db, "users", ALICE), {
    following: [BOB],
    followingCount: 1.5,
  });
  batch.update(doc(db, "users", BOB), {
    followers: [ALICE],
    followersCount: 1,
  });
  await assertFails(batch.commit());
});

test("ordinary profile edits remain allowed", async () => {
  await assertSucceeds(updateDoc(doc(userDb(ALICE), "users", ALICE), {
    name: "Alice Updated",
    username: "alice_updated",
    bio: "A new bio",
    profileImage: "https://example.test/avatar.png",
    coverImage: "https://example.test/cover.png",
  }));
});

test("ordinary profile edit cannot change relationship fields", async () => {
  await assertFails(updateDoc(doc(userDb(ALICE), "users", ALICE), {
    name: "Alice Updated",
    followers: [BOB],
    followersCount: 1,
  }));
});

test("new user with required empty relationship defaults is allowed", async () => {
  const db = userDb("dana");
  await assertSucceeds(setDoc(doc(db, "users", "dana"), userDocument("dana")));
});

test("new user with forged relationship arrays is denied", async () => {
  const db = userDb("dana");
  await assertFails(setDoc(doc(db, "users", "dana"), userDocument("dana", {
    following: [BOB],
    followingCount: 1,
  })));
});

test("new user with forged counts is denied", async () => {
  const db = userDb("dana");
  await assertFails(setDoc(doc(db, "users", "dana"), userDocument("dana", {
    followersCount: 1,
  })));
});

test("new user with non-integer relationship counts is denied", async () => {
  const db = userDb("dana");
  await assertFails(setDoc(doc(db, "users", "dana"), userDocument("dana", {
    followersCount: 0.5,
  })));
});

test("new user missing relationship defaults is denied", async () => {
  const db = userDb("dana");
  await assertFails(setDoc(doc(db, "users", "dana"), {
    uid: "dana",
    username: "dana",
    name: "Dana",
  }));
});

test("notification without reciprocal relationship is denied", async () => {
  const db = userDb(ALICE);
  await assertFails(setDoc(
    doc(db, "users", BOB, "notifications", "forged-follow"),
    notificationDocument(ALICE),
  ));
});

test("notification cannot claim a different actor", async () => {
  const db = userDb(ALICE);
  await assertFails(setDoc(
    doc(db, "users", BOB, "notifications", "forged-actor"),
    notificationDocument(CAROL),
  ));
});

test("notification is denied when relationship was already present", async () => {
  await seedRelationship(ALICE, BOB);
  const db = userDb(ALICE);
  await assertFails(setDoc(
    doc(db, "users", BOB, "notifications", "duplicate-follow"),
    notificationDocument(ALICE),
  ));
});

test("post creation, likes, and comment transactions accept application payloads", async () => {
  const db = userDb(ALICE);
  const postRef = doc(db, "posts", "compatibility-post");
  await assertSucceeds(setDoc(postRef, {
    userId: ALICE,
    username: "alice",
    userAvatar: "https://example.test/alice.png",
    caption: "A test post",
    mediaUrl: "https://example.test/post.jpg",
    mediaType: "image",
    visibility: "public",
    likes: [],
    commentsCount: 0,
    createdAt: serverTimestamp(),
  }));
  await assertSucceeds(updateDoc(postRef, { likes: arrayUnion(ALICE) }));
  await assertSucceeds(updateDoc(postRef, { likes: arrayRemove(ALICE) }));

  const commentRef = doc(db, "comments", "compatibility-comment");
  await assertSucceeds(runTransaction(db, async (transaction) => {
    const postSnapshot = await transaction.get(postRef);
    assert.equal(postSnapshot.exists(), true);
    transaction.set(commentRef, {
      postId: postRef.id,
      userId: ALICE,
      text: "A test comment",
      user: { name: "Alice", avatar: "https://example.test/alice.png" },
      createdAt: serverTimestamp(),
      likes: [],
    });
    transaction.update(postRef, { commentsCount: 1 });
  }));
  await assertSucceeds(runTransaction(db, async (transaction) => {
    const [postSnapshot, commentSnapshot] = await Promise.all([
      transaction.get(postRef),
      transaction.get(commentRef),
    ]);
    assert.equal(commentSnapshot.exists(), true);
    transaction.delete(commentRef);
    transaction.update(postRef, {
      commentsCount: Math.max(0, postSnapshot.data().commentsCount - 1),
    });
  }));
});

test("chat creation, message batch, and mark-read update accept application payloads", async () => {
  const db = userDb(ALICE);
  const chatRef = doc(db, "chats", "alice_bob");
  await assertSucceeds(setDoc(chatRef, {
    participants: [ALICE, BOB],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastMessage: "Secure Channel Established",
    lastSenderId: "system",
    unreadCount: { [ALICE]: 0, [BOB]: 0 },
  }));

  const messageRef = doc(collection(db, "chats", chatRef.id, "messages"));
  const batch = writeBatch(db);
  batch.set(messageRef, {
    type: "story_reply",
    storyContext: "https://example.test/story.jpg",
    senderId: ALICE,
    text: "Nice story",
    createdAt: serverTimestamp(),
  });
  batch.update(
    chatRef,
    "lastMessage", "Nice story",
    "lastSenderId", ALICE,
    "updatedAt", serverTimestamp(),
    new FieldPath("unreadCount", BOB), increment(1),
  );
  await assertSucceeds(batch.commit());
  await assertSucceeds(updateDoc(
    chatRef,
    new FieldPath("unreadCount", ALICE),
    0,
  ));

  await assertSucceeds(getDoc(doc(userDb(BOB), "chats", chatRef.id)));
  await assertSucceeds(getDoc(doc(userDb(BOB), "chats", chatRef.id, "messages", messageRef.id)));
  await assertFails(getDoc(doc(userDb(CAROL), "chats", chatRef.id, "messages", messageRef.id)));
});

function chatSettingsDocument(overrides = {}) {
  return {
    hiddenAt: null,
    clearedAt: null,
    pinnedAt: null,
    mutedUntil: null,
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedChatForSettings() {
  const chatRef = doc(userDb(ALICE), "chats", "alice_bob");
  await assertSucceeds(setDoc(chatRef, {
    participants: [ALICE, BOB],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastMessage: "Secure Channel Established",
    lastSenderId: "system",
    unreadCount: { [ALICE]: 0, [BOB]: 0 },
  }));
  return chatRef.id;
}

test("chat participant can read their own settings", async () => {
  const chatId = await seedChatForSettings();
  const settingsRef = doc(userDb(ALICE), "users", ALICE, "chatSettings", chatId);
  await assertSucceeds(setDoc(settingsRef, chatSettingsDocument()));
  await assertSucceeds(getDoc(settingsRef));
});

test("missing settings documents are readable as absent by a chat participant", async () => {
  const chatId = await seedChatForSettings();
  const snapshot = await getDoc(doc(userDb(ALICE), "users", ALICE, "chatSettings", chatId));
  assert.equal(snapshot.exists(), false);
});

test("participant can subscribe to their own chat settings document", async () => {
  const chatId = await seedChatForSettings();
  const settingsRef = doc(userDb(ALICE), "users", ALICE, "chatSettings", chatId);
  await assertSucceeds(setDoc(settingsRef, chatSettingsDocument()));

  let unsubscribe = () => {};
  try {
    const settingsSnapshot = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Settings listener timed out.")), 5000);
      unsubscribe = onSnapshot(settingsRef, (snapshot) => {
        clearTimeout(timeout);
        resolve(snapshot);
      }, (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });
    assert.equal(settingsSnapshot.exists(), true);
  } finally {
    unsubscribe();
  }
});

test("chat participant can create valid settings", async () => {
  const chatId = await seedChatForSettings();
  await assertSucceeds(setDoc(
    doc(userDb(ALICE), "users", ALICE, "chatSettings", chatId),
    chatSettingsDocument({ pinnedAt: serverTimestamp() }),
  ));
});

test("chat participant can update their own settings", async () => {
  const chatId = await seedChatForSettings();
  const settingsRef = doc(userDb(ALICE), "users", ALICE, "chatSettings", chatId);
  await assertSucceeds(setDoc(settingsRef, chatSettingsDocument({ pinnedAt: serverTimestamp() })));
  await assertSucceeds(updateDoc(settingsRef, {
    hiddenAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  const settings = await getDoc(settingsRef);
  assert.notEqual(settings.data().pinnedAt, null);
});

test("chat participant cannot read another participant's settings", async () => {
  const chatId = await seedChatForSettings();
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(
      doc(context.firestore(), "users", ALICE, "chatSettings", chatId),
      chatSettingsDocument(),
    );
  });
  await assertFails(getDoc(doc(userDb(BOB), "users", ALICE, "chatSettings", chatId)));
});

test("chat participant cannot write another participant's settings", async () => {
  const chatId = await seedChatForSettings();
  await assertFails(setDoc(
    doc(userDb(BOB), "users", ALICE, "chatSettings", chatId),
    chatSettingsDocument(),
  ));
});

test("chat participant can delete only their own settings", async () => {
  const chatId = await seedChatForSettings();
  const aliceSettingsRef = doc(userDb(ALICE), "users", ALICE, "chatSettings", chatId);
  await assertSucceeds(setDoc(aliceSettingsRef, chatSettingsDocument()));
  await assertSucceeds(deleteDoc(aliceSettingsRef));

  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(
      doc(context.firestore(), "users", ALICE, "chatSettings", chatId),
      chatSettingsDocument(),
    );
  });
  await assertFails(deleteDoc(doc(userDb(BOB), "users", ALICE, "chatSettings", chatId)));
});

test("nonparticipant cannot create settings for a chat", async () => {
  const chatId = await seedChatForSettings();
  await assertFails(setDoc(
    doc(userDb(CAROL), "users", CAROL, "chatSettings", chatId),
    chatSettingsDocument(),
  ));
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const settings = await getDoc(doc(context.firestore(), "users", CAROL, "chatSettings", chatId));
    assert.equal(settings.exists(), false);
  });
});

test("delete and clear settings do not delete shared chat messages", async () => {
  const chatId = await seedChatForSettings();
  const messageRef = doc(collection(userDb(ALICE), "chats", chatId, "messages"));
  await assertSucceeds(setDoc(messageRef, {
    senderId: ALICE,
    text: "Shared history remains",
    createdAt: serverTimestamp(),
  }));

  const settingsRef = doc(userDb(ALICE), "users", ALICE, "chatSettings", chatId);
  await assertSucceeds(setDoc(settingsRef, chatSettingsDocument({
    hiddenAt: serverTimestamp(),
    clearedAt: serverTimestamp(),
  })));

  await assertSucceeds(getDoc(doc(userDb(BOB), "chats", chatId)));
  const otherParticipantMessage = await getDoc(
    doc(userDb(BOB), "chats", chatId, "messages", messageRef.id),
  );
  assert.equal(otherParticipantMessage.exists(), true);
});

test("rejected settings updates leave the existing settings unchanged", async () => {
  const chatId = await seedChatForSettings();
  const settingsRef = doc(userDb(ALICE), "users", ALICE, "chatSettings", chatId);
  await assertSucceeds(setDoc(settingsRef, chatSettingsDocument()));
  await assertFails(updateDoc(settingsRef, {
    hiddenAt: "not-a-timestamp",
    updatedAt: serverTimestamp(),
  }));
  const settings = await getDoc(settingsRef);
  assert.equal(settings.data().hiddenAt, null);
  assert.equal(settings.data().pinnedAt, null);
});

test("chat settings reject unknown fields and invalid timestamp values", async () => {
  const chatId = await seedChatForSettings();
  const settingsRef = doc(userDb(ALICE), "users", ALICE, "chatSettings", chatId);
  await assertFails(setDoc(settingsRef, chatSettingsDocument({ theme: "rose" })));
  await assertFails(setDoc(settingsRef, chatSettingsDocument({ hiddenAt: "yesterday" })));
});

test("saved-post create, update, and remove accept application payloads", async () => {
  const db = userDb(ALICE);
  const savedRef = doc(db, "savedPosts", ALICE);
  await assertSucceeds(setDoc(savedRef, {
    userId: ALICE,
    postIds: arrayUnion("compatibility-post"),
  }, { merge: true }));
  await assertSucceeds(updateDoc(savedRef, {
    postIds: arrayRemove("compatibility-post"),
  }));
});

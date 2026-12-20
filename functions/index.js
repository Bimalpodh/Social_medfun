const { createHash } = require("node:crypto");
const admin = require("firebase-admin");
const { defineSecret } = require("firebase-functions/params");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");

if (admin.apps.length === 0) {
  admin.initializeApp();
}

const db = admin.firestore();
const stories = db.collection("stories");
const pendingUploads = db.collection("storyUploadCleanup");
const CLOUDINARY_CLOUD_NAME = defineSecret("CLOUDINARY_CLOUD_NAME");
const CLOUDINARY_API_KEY = defineSecret("CLOUDINARY_API_KEY");
const CLOUDINARY_API_SECRET = defineSecret("CLOUDINARY_API_SECRET");
const CLOUDINARY_SECRETS = [
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET
];
const STORY_CALLABLE_OPTIONS = {
  region: "us-central1",
  cors: [
    "http://localhost:5173",
    "https://socialmedfun.vercel.app"
  ]
};
const PAGE_SIZE = 100;
const MAX_PAGES_PER_RUN = 20;
const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;
const PENDING_UPLOAD_GRACE_MS = 6 * 60 * 60 * 1000;

const requireAuth = (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in to manage stories.");
  }
  return request.auth.uid;
};

const validStoryId = (storyId) =>
  typeof storyId === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storyId);

const validMediaType = (mediaType) =>
  mediaType === "image" || mediaType === "video";

const getExpectedPublicId = (userId, storyId) =>
  `stories/${userId}/${storyId}`;

const validateMediaUrl = (mediaUrl, mediaType) => {
  if (typeof mediaUrl !== "string") return false;
  try {
    const url = new URL(mediaUrl);
    const expectedPath = `/${CLOUDINARY_CLOUD_NAME.value()}/${mediaType}/upload/`;
    return url.protocol === "https:" &&
      url.hostname === "res.cloudinary.com" &&
      url.pathname.startsWith(expectedPath);
  } catch {
    return false;
  }
};

const destroyCloudinaryAsset = async (publicId, mediaType) => {
  if (typeof publicId !== "string" || !validMediaType(mediaType)) {
    throw new Error("Story media metadata is incomplete.");
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signatureParams = { public_id: publicId, timestamp: String(timestamp) };
  const signatureSource = Object.keys(signatureParams)
    .sort()
    .map((key) => `${key}=${signatureParams[key]}`)
    .join("&");
  const signature = createHash("sha1")
    .update(`${signatureSource}${CLOUDINARY_API_SECRET.value()}`)
    .digest("hex");
  const body = new URLSearchParams({
    api_key: CLOUDINARY_API_KEY.value(),
    public_id: publicId,
    timestamp: String(timestamp),
    signature
  });
  const cloudName = CLOUDINARY_CLOUD_NAME.value();
  const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/${mediaType}/destroy`;
  const response = await fetch(endpoint, { method: "POST", body });
  const result = await response.json();

  if (!response.ok) {
    throw new Error(`Cloudinary deletion request failed (${response.status}).`);
  }
  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary did not confirm deletion (${result.result || "unknown result"}).`);
  }
};

exports.prepareStoryUpload = onCall(STORY_CALLABLE_OPTIONS, async (request) => {
  const userId = requireAuth(request);
  const { storyId, publicId, mediaType } = request.data || {};
  if (!validStoryId(storyId) || !validMediaType(mediaType) ||
      publicId !== getExpectedPublicId(userId, storyId)) {
    throw new HttpsError("invalid-argument", "Story upload metadata is invalid.");
  }

  const cleanupRef = pendingUploads.doc(storyId);
  try {
    await cleanupRef.create({
      userId,
      publicId,
      mediaType,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
  } catch (error) {
    if (error.code === 6 || error.code === "already-exists") {
      throw new HttpsError("already-exists", "This story upload has already been prepared.");
    }
    throw error;
  }
  return { storyId };
});

exports.createStory = onCall(
  { ...STORY_CALLABLE_OPTIONS, secrets: [CLOUDINARY_CLOUD_NAME] },
  async (request) => {
    const userId = requireAuth(request);
    const { storyId, publicId, mediaUrl, mediaType } = request.data || {};
    if (!validStoryId(storyId) || !validMediaType(mediaType) ||
        publicId !== getExpectedPublicId(userId, storyId) ||
        !validateMediaUrl(mediaUrl, mediaType)) {
      throw new HttpsError("invalid-argument", "Uploaded story details are invalid.");
    }

    const storyRef = stories.doc(storyId);
    const cleanupRef = pendingUploads.doc(storyId);
    const userRef = db.collection("users").doc(userId);
    const userSnapshot = await userRef.get();
    const profile = userSnapshot.exists ? userSnapshot.data() : {};
    const username = profile.username || profile.name ||
      request.auth.token.name || request.auth.token.email?.split("@")[0] || "Member";
    const avatar = profile.profileImage || profile.avatar || request.auth.token.picture || null;
    const createdAt = admin.firestore.Timestamp.now();
    const storyData = {
      userId,
      username,
      avatar,
      mediaUrl,
      mediaType,
      publicId,
      createdAt,
      expiresAt: admin.firestore.Timestamp.fromMillis(
        createdAt.toMillis() + STORY_LIFETIME_MS
      ),
      seenBy: []
    };

    await db.runTransaction(async (transaction) => {
      const existingStory = await transaction.get(storyRef);
      if (existingStory.exists) {
        const existingData = existingStory.data();
        if (existingData.userId === userId && existingData.publicId === publicId) return;
        throw new HttpsError("already-exists", "This story ID is already in use.");
      }

      const cleanupSnapshot = await transaction.get(cleanupRef);
      if (!cleanupSnapshot.exists ||
          cleanupSnapshot.data().userId !== userId ||
          cleanupSnapshot.data().publicId !== publicId ||
          cleanupSnapshot.data().mediaType !== mediaType) {
        throw new HttpsError("failed-precondition", "Story upload was not prepared.");
      }

      transaction.create(storyRef, storyData);
      transaction.delete(cleanupRef);
    });

    return { storyId };
  }
);

exports.deleteStory = onCall(
  { ...STORY_CALLABLE_OPTIONS, secrets: CLOUDINARY_SECRETS },
  async (request) => {
    const userId = requireAuth(request);
    const { storyId } = request.data || {};
    if (typeof storyId !== "string" || storyId.length === 0) {
      throw new HttpsError("invalid-argument", "A story ID is required.");
    }

    const storyRef = stories.doc(storyId);
    const storySnapshot = await storyRef.get();
    if (!storySnapshot.exists) return { deleted: false };

    const story = storySnapshot.data();
    if (story.userId !== userId) {
      throw new HttpsError("permission-denied", "You can only delete your own stories.");
    }
    try {
      await destroyCloudinaryAsset(story.publicId, story.mediaType);
      await storyRef.delete();
    } catch (error) {
      console.error("Story deletion failed; Firestore record retained for retry.", {
        storyId,
        error: error.message
      });
      throw new HttpsError("internal", "Story media could not be fully deleted. Please retry.");
    }

    console.info("Story and its Cloudinary asset deleted.", { storyId });
    return { deleted: true };
  }
);

const processPages = async (baseQuery, processDocument, label, maxPages = MAX_PAGES_PER_RUN) => {
  let cursor = null;
  let processed = 0;

  for (let pageNumber = 0; pageNumber < maxPages; pageNumber += 1) {
    const pageQuery = cursor
      ? baseQuery.startAfter(cursor).limit(PAGE_SIZE)
      : baseQuery.limit(PAGE_SIZE);
    const page = await pageQuery.get();
    if (page.empty) break;

    await Promise.all(page.docs.map(async (document) => {
      try {
        await processDocument(document);
        processed += 1;
      } catch (error) {
        console.error(`${label} cleanup failed; record retained for retry.`, {
          documentId: document.id,
          error: error.message
        });
      }
    }));

    cursor = page.docs[page.docs.length - 1];
    if (page.size < PAGE_SIZE) break;
  }

  return processed;
};

exports.cleanupExpiredStories = onSchedule(
  {
    region: "us-central1",
    schedule: "every 60 minutes",
    timeZone: "UTC",
    secrets: CLOUDINARY_SECRETS
  },
  async () => {
    const now = admin.firestore.Timestamp.now();
    const expiredQuery = stories
      .where("expiresAt", "<=", now)
      .orderBy("expiresAt");
    const expiredCount = await processPages(
      expiredQuery,
      async (storyDocument) => {
        const story = storyDocument.data();
        await destroyCloudinaryAsset(story.publicId, story.mediaType);
        await storyDocument.ref.delete();
        console.info("Expired story and its Cloudinary asset deleted.", {
          storyId: storyDocument.id
        });
      },
      "Expired story"
    );

    const pendingCutoff = admin.firestore.Timestamp.fromMillis(
      Date.now() - PENDING_UPLOAD_GRACE_MS
    );
    const staleUploadQuery = pendingUploads
      .where("createdAt", "<=", pendingCutoff)
      .orderBy("createdAt");
    const cleanupCount = await processPages(
      staleUploadQuery,
      async (uploadDocument) => {
        const pending = uploadDocument.data();
        await destroyCloudinaryAsset(pending.publicId, pending.mediaType);
        await uploadDocument.ref.delete();
        console.info("Abandoned story upload cleaned.", { uploadId: uploadDocument.id });
      },
      "Abandoned story upload",
      5
    );

    console.info("Scheduled story cleanup complete.", { expiredCount, cleanupCount });
  }
);

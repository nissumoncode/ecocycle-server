import { ObjectId, type Document, type Filter } from "mongodb";
import CollectionRequest from "../modules/requests/request.model.js";
import { USER_ROLES } from "../constants/index.js";

export interface NormalizedUser {
  id: string;
  name: string;
  email: string;
  phoneNumber: string;
  role: string;
  image: string | null;

  banned: boolean;
  banReason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export const getUserCollection = () => CollectionRequest.db.collection("user");

export const buildUserIdFilter = (userId: string): Filter<Document> => {
  const trimmed = userId.trim();

  if (ObjectId.isValid(trimmed) && String(new ObjectId(trimmed)) === trimmed) {
    return {
      $or: [{ _id: new ObjectId(trimmed) }, { id: trimmed }],
    };
  }

  return { id: trimmed };
};

export const normalizeUserDoc = (doc: Document): NormalizedUser => ({
  id: typeof doc.id === "string" && doc.id.trim() ? doc.id : String(doc._id),
  name: typeof doc.name === "string" ? doc.name : "",
  email: typeof doc.email === "string" ? doc.email : "",
  phoneNumber: typeof doc.phoneNumber === "string" ? doc.phoneNumber : "",
  role: typeof doc.role === "string" ? doc.role : USER_ROLES.CUSTOMER,
  image: typeof doc.image === "string" ? doc.image : null,

  banned: doc.banned === true,
  banReason: typeof doc.banReason === "string" ? doc.banReason : null,
  ...(doc.createdAt instanceof Date ? { createdAt: doc.createdAt } : {}),
  ...(doc.updatedAt instanceof Date ? { updatedAt: doc.updatedAt } : {}),
});

export const findUserById = async (
  userId: string
): Promise<NormalizedUser | null> => {
  if (!userId.trim()) return null;

  const doc = await getUserCollection().findOne(buildUserIdFilter(userId));
  return doc ? normalizeUserDoc(doc) : null;
};

export const findUserImagePublicIdById = async (
  userId: string
): Promise<{ imagePublicId: string | null } | null> => {
  if (!userId.trim()) return null;

  const doc = await getUserCollection().findOne(
    buildUserIdFilter(userId),
    { projection: { imagePublicId: 1 } }
  );

  if (!doc) return null;

  return {
    imagePublicId:
      typeof doc.imagePublicId === "string" ? doc.imagePublicId : null,
  };
};

export const findActiveOperatorById = async (
  operatorId: string
): Promise<NormalizedUser | null> => {
  if (!operatorId.trim()) return null;

  const filter: Filter<Document> = {
    $and: [
      buildUserIdFilter(operatorId),
      { role: USER_ROLES.OPERATOR },
      { banned: { $ne: true } },
    ],
  };

  const doc = await getUserCollection().findOne(filter);
  return doc ? normalizeUserDoc(doc) : null;
};

export const updateUserById = async (
  userId: string,
  update: Record<string, unknown>
): Promise<NormalizedUser | null> => {
  if (!userId.trim()) return null;

  const result = await getUserCollection().findOneAndUpdate(
    buildUserIdFilter(userId),
    {
      $set: {
        ...update,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  return result ? normalizeUserDoc(result) : null;
};

import ContactMessage from "./contact.model.js";
import type { CreateContactInput } from "./contact.validation.js";

export const createContactMessage = async (
  payload: CreateContactInput
) => {
  const contactMessage = await ContactMessage.create({
    name: payload.name,
    email: payload.email.toLowerCase(),
    subject: payload.subject,
    message: payload.message,
  });

  return contactMessage;
};

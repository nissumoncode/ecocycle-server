import { Router } from "express";
import validate from "../../middlewares/validate.middleware.js";
import { submitContactMessage } from "./contact.controller.js";
import { createContactSchema } from "./contact.validation.js";

const router = Router();

router.post(
  "/",
  validate(createContactSchema),
  submitContactMessage
);

export default router;

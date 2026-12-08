export const MESSAGE_MIN_CHARS = 10;
export const MESSAGE_MAX_CHARS = 2000;
export const NAME_MAX_CHARS = 100;
export const EMAIL_MAX_CHARS = 255;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ContactMessageFields {
  name: string;
  email: string;
  message: string;
}

export type ContactMessageError = "nameRequired" | "tooLong" | "emailInvalid" | "messageTooShort";

export type ContactMessageErrors = Partial<Record<keyof ContactMessageFields, ContactMessageError>>;

/** The same limits the API enforces, so a message is rejected before it is sent. */
export function validateContactMessage(fields: ContactMessageFields): ContactMessageErrors {
  const errors: ContactMessageErrors = {};
  const name = fields.name.trim();
  const email = fields.email.trim();
  const messageLength = [...fields.message.trim()].length;

  if (!name) errors.name = "nameRequired";
  else if ([...name].length > NAME_MAX_CHARS) errors.name = "tooLong";

  if (!EMAIL_PATTERN.test(email) || [...email].length > EMAIL_MAX_CHARS) {
    errors.email = "emailInvalid";
  }

  if (messageLength < MESSAGE_MIN_CHARS) errors.message = "messageTooShort";
  else if (messageLength > MESSAGE_MAX_CHARS) errors.message = "tooLong";

  return errors;
}

import { randomInt } from "node:crypto";

const generateRequestNumber = (): string => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  const randomCode = randomInt(100000, 1000000);

  return `ECO-${year}${month}${day}-${randomCode}`;
};

export default generateRequestNumber;

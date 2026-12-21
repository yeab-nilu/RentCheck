import { PHOTO_RULES, PROPERTY_TYPES } from "./propertyOptions.js";

// Checks the "add property" form before sending it. Returns a message, or "" if all is fine.
// (The database checks again - this is only for quick, friendly feedback.)

export function validatePropertyForm(form, photoCount) {
  const title = form.title.trim();
  const description = form.description.trim();
  const city = form.city.trim();
  const neighborhood = form.neighborhood.trim();

  if (title.length < 5 || title.length > 100) return "The title must be 5 to 100 characters.";
  if (!PROPERTY_TYPES.some((type) => type.value === form.propertyType)) return "Choose the property type.";
  if (city.length < 2) return "Enter the city.";
  if (neighborhood.length < 2) return "Enter the neighborhood, for example Bole or Piassa.";

  const rent = Number(form.monthlyRent);
  if (!form.monthlyRent || !Number.isFinite(rent) || rent <= 0) return "Enter the monthly rent in birr.";
  if (rent > 100000000) return "That rent looks too high. Please check it.";

  if (!isWholeNumberBetween(form.bedrooms, 0, 20)) return "Bedrooms must be a number from 0 to 20 (0 for a studio or single room).";
  if (!isWholeNumberBetween(form.bathrooms, 0, 20)) return "Bathrooms must be a number from 0 to 20.";
  if (form.sizeSqm !== "" && !isWholeNumberBetween(form.sizeSqm, 5, 5000)) return "Size must be between 5 and 5000 square metres, or left empty.";

  if (description.length < 20) return "Describe the property in at least 20 characters.";
  if (description.length > 2000) return "The description is too long (2000 characters at most).";

  if (photoCount < PHOTO_RULES.minPhotos) return `Add at least ${PHOTO_RULES.minPhotos} photos.`;
  if (photoCount > PHOTO_RULES.maxPhotos) return `Add at most ${PHOTO_RULES.maxPhotos} photos.`;
  return "";
}

function isWholeNumberBetween(value, min, max) {
  if (value === "" || value === null || value === undefined) return false;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max;
}

// Checks one picked file. Returns a message, or "" if it is fine.
export function validatePhotoFile(file) {
  if (!PHOTO_RULES.acceptedTypes.includes(file.type)) return `${file.name}: only JPG, PNG or WebP photos are accepted.`;
  if (file.size > PHOTO_RULES.maxOriginalSizeMB * 1024 * 1024) return `${file.name}: the photo is bigger than ${PHOTO_RULES.maxOriginalSizeMB} MB.`;
  return "";
}

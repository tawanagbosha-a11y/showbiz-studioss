// Business contact details. Later editable from Admin > Settings (Stage 7).
// Anything in [BRACKETS] is a placeholder still to be supplied.
export const site = {
  name: "Showbiz Studios",
  altName: "Showbiz Creative Agency",
  phone: "+263784948555", // confirm: same as WhatsApp?
  whatsapp: "263784948555", // wa.me format: international, no "+"
  whatsappMessage: "Hi Showbiz Studios, I'd like to talk about a project",
  email: "[EMAIL]",
  address: {
    street: "[STREET]",
    suburb: "Belvedere",
    city: "Harare",
    country: "Zimbabwe",
    countryCode: "ZW",
  },
  socials: "[SOCIAL_HANDLES]",
  businessRegistration: "[BUSINESS_REGISTRATION_NUMBER]",
} as const;

export const whatsappLink = (message: string = site.whatsappMessage) =>
  `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(message)}`;

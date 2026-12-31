const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Kathmandu",
});

export const formatCallDate = (value: string) => `${dateTime.format(new Date(value))} NPT`;
export const directionLabel = { inbound: "Inbound", outbound: "Outbound", whatsapp: "WhatsApp" };

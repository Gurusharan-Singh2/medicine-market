"use client";
/** Any button that opens the location picker. */
export function OpenLocationButton(props: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "type">) {
  return <button type="button" {...props} onClick={() => window.dispatchEvent(new Event("open-location"))} />;
}

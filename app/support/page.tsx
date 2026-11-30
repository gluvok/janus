import type { Metadata } from "next";
import { SupportForm } from "./support-form";

export const metadata: Metadata = {
  title: "Support | Mesto",
  description: "Technical assistance and customer helpdesk.",
};

export default function SupportPage() {
  return <SupportForm />;
}

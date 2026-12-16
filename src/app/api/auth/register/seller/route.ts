import { handleRegistration } from "@/lib/auth/registration-handler";

export async function POST(request: Request) {
  return handleRegistration(request, "seller");
}

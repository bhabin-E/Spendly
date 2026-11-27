import { requireOptionalNativeModule } from "expo";

export interface InboxSms {
  id: number;
  sender: string | null;
  date: number;
  body: string | null;
}

interface PocketwiseSmsNativeModule {
  getInboxMessages(
    minDate: number,
    maxDate: number,
    afterDate: number,
    afterId: number,
    limit: number,
  ): Promise<InboxSms[]>;
}

const nativeModule =
  requireOptionalNativeModule<PocketwiseSmsNativeModule>("PocketwiseSms");

export async function getInboxMessages(
  minDate: number,
  maxDate: number,
  afterDate: number,
  afterId: number,
  limit = 200,
): Promise<InboxSms[]> {
  if (!nativeModule) {
    throw new Error(
      "SMS reading requires the Pocketwise Android development build. Expo Go does not include the SMS reader.",
    );
  }
  return nativeModule.getInboxMessages(
    minDate,
    maxDate,
    afterDate,
    afterId,
    limit,
  );
}

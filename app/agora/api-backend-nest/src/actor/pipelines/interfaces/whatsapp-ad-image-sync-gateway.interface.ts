export const WHATSAPP_AD_IMAGE_SYNC_GATEWAY = Symbol(
  'WHATSAPP_AD_IMAGE_SYNC_GATEWAY',
);

export interface IWhatsappAdImageSyncGateway {
  syncImages(input: {
    sourceId: string;
    originalImageUrl: string | null;
    thumbnailUrl: string | null;
  }): Promise<void>;
}

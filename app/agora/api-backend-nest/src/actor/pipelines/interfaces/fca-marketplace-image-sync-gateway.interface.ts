export const FCA_MARKETPLACE_IMAGE_SYNC_GATEWAY = Symbol(
  'FCA_MARKETPLACE_IMAGE_SYNC_GATEWAY',
);

export interface IFcaMarketplaceImageSyncGateway {
  syncImage(sourceId: string, imageUrl: string): Promise<void>;
}

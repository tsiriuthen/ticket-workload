export interface PackageOption {
  code: string;
  name: string;
  isSample: boolean;
}

export interface SubscriptionView {
  packageCode: string;
  packageName: string;
  packageIsSample: boolean;
  trialEndsAt: string | null;
  packageEffectiveAt: string;
  inTrial: boolean;
}

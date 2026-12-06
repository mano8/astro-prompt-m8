export const PROMPT_ENGINE_M8_CONTRACT_ID = "prompt-engine-m8";
// Moved 2.0.0 -> 2.1.0 with prompt-engine-m8's own CONTRACT_VERSION, for the
// `A-C8` export routes (`GET /prompt-block/export/`, `GET /prompt-template/
// export/`). This package calls them, so it must not accept a service that
// predates them: the axis is compared by exact string equality below, which is
// what makes a 2.0.0 service fail preflight loudly instead of answering 404 on
// "Export all" after passing it (`H12`, `B20`).
export const PROMPT_ENGINE_M8_CONTRACT_VERSION = "2.1.0";
export const PROMPT_ENGINE_M8_CONTRACT = `${PROMPT_ENGINE_M8_CONTRACT_ID}@${PROMPT_ENGINE_M8_CONTRACT_VERSION}` as const;
// The service-version axis mirrors prompt-engine-m8's own CONTRACT_RANGE
// (``>=2.1.0 <3.0.0``). It is orthogonal to the contract axis above and was left
// on the 1.x baseline when the contract moved to 2.0.0, which made this guard
// reject the very service it targets — hence the rule it now follows: the floor
// moves whenever the contract axis does. The tested version is simply the
// newest published service this client was exercised against: 2.2.3, whose
// published OpenAPI differs from 2.1.0's in ``info.version`` alone (2.2.2 and
// 2.2.3 move only dependencies: fastapi-m8 4.6.2 then 4.7.0, auth-sdk-m8 3.2.3
// then 3.3.0).
export const PROMPT_ENGINE_M8_TESTED_SERVICE_VERSION = "2.2.3";
export const PROMPT_ENGINE_M8_MIN_SERVICE_VERSION = "2.1.0";
export const PROMPT_ENGINE_M8_MAX_SERVICE_VERSION_EXCLUSIVE = "3.0.0";
export const PROMPT_ENGINE_M8_SERVICE_VERSION_RANGE = `>=${PROMPT_ENGINE_M8_MIN_SERVICE_VERSION} <${PROMPT_ENGINE_M8_MAX_SERVICE_VERSION_EXCLUSIVE}`;

export type PromptEngineM8CompatibilityStatus = "compatible" | "incompatible" | "unknown";

export type PromptEngineM8VersionMetadata = {
  contract?: unknown;
  contract_version?: unknown;
  prompt_contract?: unknown;
  prompt_contract_version?: unknown;
  prompt_engine_m8_contract?: unknown;
  version?: unknown;
  service_version?: unknown;
  prompt_engine_m8_version?: unknown;
  service?: unknown;
  api_version?: unknown;
};

export type PromptEngineM8Compatibility = {
  status: PromptEngineM8CompatibilityStatus;
  expectedContract: typeof PROMPT_ENGINE_M8_CONTRACT;
  expectedServiceVersionRange: typeof PROMPT_ENGINE_M8_SERVICE_VERSION_RANGE;
  contractVersion?: string;
  serviceVersion?: string;
  reason?: string;
};

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function contractObjectVersion(value: unknown): string | undefined {
  if (typeof value === "object" && value !== null) {
    return stringValue((value as { version?: unknown }).version);
  }
  return undefined;
}

// Read ``contract.name`` from the GET /meta nested contract object.
//
// The flat-string contract forms carry the issuer id inline (``prompt-engine-m8@2.0.0``)
// and are checked against it, but the nested object splits id and version apart.
// Without reading ``name`` the version check alone would bless any service whose
// contract happens to sit at the same version - and ``mount_service_meta`` is a
// shared auth-sdk-m8 helper, so every M8 service serves this same payload shape
// at ``{API_PREFIX}/meta``. A host pointed at the wrong sibling is exactly the
// misconfiguration the preflight exists to name.
function contractObjectName(value: unknown): string | undefined {
  if (typeof value === "object" && value !== null) {
    return stringValue((value as { name?: unknown }).name);
  }
  return undefined;
}

function parseSemver(version: string): [number, number, number] | undefined {
  const separatorIndexes = [version.indexOf("-"), version.indexOf("+")]
    .filter((index) => index >= 0)
    .sort((left, right) => left - right);
  const core = version.slice(0, separatorIndexes[0]);
  const values = core.split(".");

  if (
    values.length !== 3 ||
    values.some(
      (value) =>
        value.length === 0 ||
        [...value].some((character) => character < "0" || character > "9")
    )
  ) {
    return undefined;
  }

  return [Number(values[0]), Number(values[1]), Number(values[2])];
}

function compareSemver(left: string, right: string): number | undefined {
  const parsedLeft = parseSemver(left);
  const parsedRight = parseSemver(right);
  if (!parsedLeft || !parsedRight) return undefined;
  for (let index = 0; index < parsedLeft.length; index += 1) {
    if (parsedLeft[index] > parsedRight[index]) return 1;
    if (parsedLeft[index] < parsedRight[index]) return -1;
  }
  return 0;
}

export function isPromptEngineM8ServiceVersionCompatible(version: string): boolean {
  const aboveMin = compareSemver(version, PROMPT_ENGINE_M8_MIN_SERVICE_VERSION);
  const belowMax = compareSemver(version, PROMPT_ENGINE_M8_MAX_SERVICE_VERSION_EXCLUSIVE);
  return aboveMin !== undefined && belowMax !== undefined && aboveMin >= 0 && belowMax < 0;
}

export function getPromptEngineM8Compatibility(
  metadata: PromptEngineM8VersionMetadata = {}
): PromptEngineM8Compatibility {
  const contractVersion =
    stringValue(metadata.prompt_contract_version) ??
    stringValue(metadata.contract_version) ??
    stringValue(metadata.prompt_engine_m8_contract) ??
    stringValue(metadata.prompt_contract) ??
    contractObjectVersion(metadata.contract) ??
    stringValue(metadata.contract);
  const serviceVersion =
    stringValue(metadata.prompt_engine_m8_version) ??
    stringValue(metadata.service_version) ??
    stringValue(metadata.version);

  // Checked before the version, so a wrong service is reported as a wrong
  // service rather than as a version mismatch. Only applies when the payload
  // names an id at all - a nested contract without a `name` still falls through
  // to the version comparison below.
  const contractName = contractObjectName(metadata.contract);
  if (contractName && contractName !== PROMPT_ENGINE_M8_CONTRACT_ID) {
    return {
      status: "incompatible",
      expectedContract: PROMPT_ENGINE_M8_CONTRACT,
      expectedServiceVersionRange: PROMPT_ENGINE_M8_SERVICE_VERSION_RANGE,
      contractVersion,
      serviceVersion,
      reason: `Expected ${PROMPT_ENGINE_M8_CONTRACT}, received the ${contractName} contract - check the configured prompt API base`
    };
  }

  if (
    contractVersion &&
    contractVersion !== PROMPT_ENGINE_M8_CONTRACT_VERSION &&
    contractVersion !== PROMPT_ENGINE_M8_CONTRACT
  ) {
    return {
      status: "incompatible",
      expectedContract: PROMPT_ENGINE_M8_CONTRACT,
      expectedServiceVersionRange: PROMPT_ENGINE_M8_SERVICE_VERSION_RANGE,
      contractVersion,
      serviceVersion,
      reason: `Expected ${PROMPT_ENGINE_M8_CONTRACT}, received ${contractVersion}`
    };
  }

  if (serviceVersion && !isPromptEngineM8ServiceVersionCompatible(serviceVersion)) {
    return {
      status: "incompatible",
      expectedContract: PROMPT_ENGINE_M8_CONTRACT,
      expectedServiceVersionRange: PROMPT_ENGINE_M8_SERVICE_VERSION_RANGE,
      contractVersion,
      serviceVersion,
      reason: `Expected prompt-engine-m8 service version ${PROMPT_ENGINE_M8_SERVICE_VERSION_RANGE}, received ${serviceVersion}`
    };
  }

  if (contractVersion || serviceVersion) {
    return {
      status: "compatible",
      expectedContract: PROMPT_ENGINE_M8_CONTRACT,
      expectedServiceVersionRange: PROMPT_ENGINE_M8_SERVICE_VERSION_RANGE,
      contractVersion,
      serviceVersion
    };
  }

  return {
    status: "unknown",
    expectedContract: PROMPT_ENGINE_M8_CONTRACT,
    expectedServiceVersionRange: PROMPT_ENGINE_M8_SERVICE_VERSION_RANGE,
    reason: "No prompt-engine-m8 contract or service version metadata was provided"
  };
}

export function assertPromptEngineM8Compatibility(
  metadata: PromptEngineM8VersionMetadata,
  requireKnown = true
): PromptEngineM8Compatibility {
  const compatibility = getPromptEngineM8Compatibility(metadata);
  if (
    compatibility.status === "incompatible" ||
    (requireKnown && compatibility.status === "unknown")
  ) {
    throw new Error(compatibility.reason);
  }
  return compatibility;
}

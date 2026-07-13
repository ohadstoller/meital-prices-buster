const DRAFT_2020_12 = "https://json-schema.org/draft/2020-12/schema";

const SUPPORTED_KEYWORDS = new Set([
  "$defs",
  "$id",
  "$ref",
  "$schema",
  "additionalProperties",
  "const",
  "description",
  "enum",
  "format",
  "items",
  "maxLength",
  "minItems",
  "minLength",
  "minimum",
  "oneOf",
  "pattern",
  "properties",
  "propertyNames",
  "required",
  "title",
  "type",
  "uniqueItems",
]);

const SUPPORTED_TYPES = new Set([
  "array",
  "boolean",
  "integer",
  "null",
  "number",
  "object",
  "string",
]);

type JsonObject = Record<string, unknown>;

export interface StrictSchemaValidationResult {
  valid: boolean;
  errors: string[];
}

export type StrictSchemaValidator = (
  value: unknown,
) => StrictSchemaValidationResult;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertSchemaObject(value: unknown, path: string): asserts value is JsonObject {
  if (!isObject(value)) {
    throw new Error(`${path}: boolean and non-object schemas are unsupported`);
  }
}

function assertStringArray(value: unknown, path: string): asserts value is string[] {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
    throw new Error(`${path}: expected an array of strings`);
  }
}

function decodeJsonPointerToken(token: string): string {
  return token.replace(/~1/g, "/").replace(/~0/g, "~");
}

function jsonEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((entry, index) => jsonEqual(entry, right[index]))
    );
  }
  if (isObject(left) && isObject(right)) {
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    return (
      jsonEqual(leftKeys, rightKeys) &&
      leftKeys.every((key) => jsonEqual(left[key], right[key]))
    );
  }
  return false;
}

function matchesType(value: unknown, type: string): boolean {
  switch (type) {
    case "array":
      return Array.isArray(value);
    case "boolean":
      return typeof value === "boolean";
    case "integer":
      return typeof value === "number" && Number.isFinite(value) && Number.isInteger(value);
    case "null":
      return value === null;
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "object":
      return isObject(value);
    case "string":
      return typeof value === "string";
    default:
      return false;
  }
}

function isRfc3339DateTime(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$/.exec(
    value,
  );
  if (!match) return false;

  const [, year, month, day, hour, minute, second, , offset] = match;
  const [yearNumber, monthNumber, dayNumber, hourNumber, minuteNumber, secondNumber] = [
    year,
    month,
    day,
    hour,
    minute,
    second,
  ].map(Number);
  const leapYear = yearNumber % 4 === 0 && (yearNumber % 100 !== 0 || yearNumber % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (
    monthNumber < 1 ||
    monthNumber > 12 ||
    dayNumber < 1 ||
    dayNumber > daysInMonth[monthNumber - 1] ||
    hourNumber > 23 ||
    minuteNumber > 59 ||
    secondNumber > 60
  ) {
    return false;
  }
  if (offset !== "Z") {
    const [offsetHour, offsetMinute] = offset.slice(1).split(":").map(Number);
    if (offsetHour > 23 || offsetMinute > 59) return false;
  }
  return true;
}

/**
 * A deliberately small Draft 2020-12 compiler for the checked-in evidence
 * schemas. It is test-only: every unsupported keyword is a compile error so a
 * schema edit cannot silently outgrow the assertions executed by this suite.
 */
export function compileStrictDraft202012Schema(
  source: unknown,
): StrictSchemaValidator {
  assertSchemaObject(source, "#");
  if (source.$schema !== DRAFT_2020_12) {
    throw new Error(`#: $schema must be ${DRAFT_2020_12}`);
  }

  const definitions = source.$defs;
  if (definitions !== undefined && !isObject(definitions)) {
    throw new Error("#/$defs: expected an object");
  }

  const resolveReference = (reference: unknown, path: string): JsonObject => {
    if (typeof reference !== "string") {
      throw new Error(`${path}/$ref: expected a string`);
    }
    const match = /^#\/\$defs\/([^/]+)$/.exec(reference);
    if (!match) {
      throw new Error(`${path}/$ref: only local #/$defs references are supported`);
    }
    const name = decodeJsonPointerToken(match[1]);
    const target = definitions?.[name];
    assertSchemaObject(target, `${path}/$ref(${reference})`);
    return target;
  };

  const inspectSchema = (schema: unknown, path: string): void => {
    assertSchemaObject(schema, path);
    for (const keyword of Object.keys(schema)) {
      if (!SUPPORTED_KEYWORDS.has(keyword)) {
        throw new Error(`${path}: unsupported schema keyword ${keyword}`);
      }
    }

    if (schema.$schema !== undefined && schema.$schema !== DRAFT_2020_12) {
      throw new Error(`${path}/$schema: unsupported dialect`);
    }
    for (const annotation of ["$id", "title", "description"] as const) {
      if (schema[annotation] !== undefined && typeof schema[annotation] !== "string") {
        throw new Error(`${path}/${annotation}: expected a string`);
      }
    }
    if (schema.$ref !== undefined) resolveReference(schema.$ref, path);

    if (schema.type !== undefined) {
      const types = Array.isArray(schema.type) ? schema.type : [schema.type];
      if (
        types.length === 0 ||
        types.some((type) => typeof type !== "string" || !SUPPORTED_TYPES.has(type)) ||
        new Set(types).size !== types.length
      ) {
        throw new Error(`${path}/type: unsupported or duplicate JSON type`);
      }
    }
    if (schema.enum !== undefined && (!Array.isArray(schema.enum) || schema.enum.length === 0)) {
      throw new Error(`${path}/enum: expected a non-empty array`);
    }
    if (schema.required !== undefined) {
      assertStringArray(schema.required, `${path}/required`);
      if (new Set(schema.required).size !== schema.required.length) {
        throw new Error(`${path}/required: duplicate property name`);
      }
    }
    for (const keyword of ["minLength", "maxLength", "minItems"] as const) {
      const value = schema[keyword];
      if (value !== undefined && (!Number.isInteger(value) || (value as number) < 0)) {
        throw new Error(`${path}/${keyword}: expected a non-negative integer`);
      }
    }
    if (schema.minimum !== undefined && (typeof schema.minimum !== "number" || !Number.isFinite(schema.minimum))) {
      throw new Error(`${path}/minimum: expected a finite number`);
    }
    if (schema.uniqueItems !== undefined && typeof schema.uniqueItems !== "boolean") {
      throw new Error(`${path}/uniqueItems: expected a boolean`);
    }
    if (schema.pattern !== undefined) {
      if (typeof schema.pattern !== "string") {
        throw new Error(`${path}/pattern: expected a string`);
      }
      try {
        new RegExp(schema.pattern, "u");
      } catch {
        throw new Error(`${path}/pattern: invalid ECMAScript regular expression`);
      }
    }
    if (schema.format !== undefined && schema.format !== "date-time") {
      throw new Error(`${path}/format: only date-time is supported`);
    }

    if (schema.properties !== undefined) {
      if (!isObject(schema.properties)) throw new Error(`${path}/properties: expected an object`);
      for (const [name, child] of Object.entries(schema.properties)) {
        inspectSchema(child, `${path}/properties/${name}`);
      }
    }
    if (schema.$defs !== undefined) {
      if (!isObject(schema.$defs)) throw new Error(`${path}/$defs: expected an object`);
      for (const [name, child] of Object.entries(schema.$defs)) {
        inspectSchema(child, `${path}/$defs/${name}`);
      }
    }
    if (schema.oneOf !== undefined) {
      if (!Array.isArray(schema.oneOf) || schema.oneOf.length === 0) {
        throw new Error(`${path}/oneOf: expected a non-empty array`);
      }
      schema.oneOf.forEach((child, index) => inspectSchema(child, `${path}/oneOf/${index}`));
    }
    if (schema.items !== undefined) inspectSchema(schema.items, `${path}/items`);
    if (schema.propertyNames !== undefined) inspectSchema(schema.propertyNames, `${path}/propertyNames`);
    if (
      schema.additionalProperties !== undefined &&
      typeof schema.additionalProperties !== "boolean"
    ) {
      inspectSchema(schema.additionalProperties, `${path}/additionalProperties`);
    }
  };

  inspectSchema(source, "#");

  const validateSchema = (
    schema: JsonObject,
    value: unknown,
    instancePath: string,
    errors: string[],
  ): void => {
    if (schema.$ref !== undefined) {
      validateSchema(resolveReference(schema.$ref, instancePath), value, instancePath, errors);
    }

    if (schema.type !== undefined) {
      const types = (Array.isArray(schema.type) ? schema.type : [schema.type]) as string[];
      if (!types.some((type) => matchesType(value, type))) {
        errors.push(`${instancePath}: expected type ${types.join("|")}`);
        return;
      }
    }
    if (schema.const !== undefined && !jsonEqual(value, schema.const)) {
      errors.push(`${instancePath}: value does not equal const`);
    }
    if (schema.enum !== undefined && !(schema.enum as unknown[]).some((entry) => jsonEqual(value, entry))) {
      errors.push(`${instancePath}: value is not in enum`);
    }
    if (schema.oneOf !== undefined) {
      const branchErrors = (schema.oneOf as JsonObject[]).map((branch) => {
        const candidateErrors: string[] = [];
        validateSchema(branch, value, instancePath, candidateErrors);
        return candidateErrors;
      });
      const matchCount = branchErrors.filter((candidateErrors) => candidateErrors.length === 0).length;
      if (matchCount !== 1) {
        errors.push(`${instancePath}: expected exactly one oneOf branch, matched ${matchCount}`);
      }
    }

    if (typeof value === "string") {
      if (schema.minLength !== undefined && [...value].length < (schema.minLength as number)) {
        errors.push(`${instancePath}: shorter than minLength`);
      }
      if (schema.maxLength !== undefined && [...value].length > (schema.maxLength as number)) {
        errors.push(`${instancePath}: longer than maxLength`);
      }
      if (schema.pattern !== undefined && !new RegExp(schema.pattern as string, "u").test(value)) {
        errors.push(`${instancePath}: does not match pattern`);
      }
      if (schema.format === "date-time" && !isRfc3339DateTime(value)) {
        errors.push(`${instancePath}: invalid date-time`);
      }
    }
    if (typeof value === "number" && schema.minimum !== undefined && value < (schema.minimum as number)) {
      errors.push(`${instancePath}: below minimum`);
    }

    if (Array.isArray(value)) {
      if (schema.minItems !== undefined && value.length < (schema.minItems as number)) {
        errors.push(`${instancePath}: fewer than minItems`);
      }
      if (
        schema.uniqueItems === true &&
        value.some((entry, index) => value.slice(0, index).some((seen) => jsonEqual(entry, seen)))
      ) {
        errors.push(`${instancePath}: items are not unique`);
      }
      if (schema.items !== undefined) {
        value.forEach((entry, index) =>
          validateSchema(schema.items as JsonObject, entry, `${instancePath}/${index}`, errors),
        );
      }
    }

    if (isObject(value)) {
      const properties = isObject(schema.properties) ? schema.properties : {};
      if (schema.required !== undefined) {
        for (const requiredName of schema.required as string[]) {
          if (!Object.prototype.hasOwnProperty.call(value, requiredName)) {
            errors.push(`${instancePath}: missing required property ${requiredName}`);
          }
        }
      }
      if (schema.propertyNames !== undefined) {
        for (const name of Object.keys(value)) {
          validateSchema(schema.propertyNames as JsonObject, name, `${instancePath}/<propertyName>`, errors);
        }
      }
      for (const [name, entry] of Object.entries(value)) {
        if (Object.prototype.hasOwnProperty.call(properties, name)) {
          validateSchema(properties[name] as JsonObject, entry, `${instancePath}/${name}`, errors);
        } else if (schema.additionalProperties === false) {
          errors.push(`${instancePath}: additional property ${name}`);
        } else if (isObject(schema.additionalProperties)) {
          validateSchema(schema.additionalProperties, entry, `${instancePath}/${name}`, errors);
        }
      }
    }
  };

  return (value: unknown) => {
    const errors: string[] = [];
    validateSchema(source, value, "$", errors);
    return { valid: errors.length === 0, errors };
  };
}

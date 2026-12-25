
(function (scope) {
  function isPlainObject(value) {
    return (
      value !== null &&
      value !== undefined &&
      typeof value === "object" &&
      !Array.isArray(value)
    );
  }

  scope.RoProTypeGuards = scope.RoProTypeGuards || {};
  scope.RoProTypeGuards.isPlainObject = isPlainObject;
})(typeof globalThis !== "undefined" ? globalThis : (typeof self !== "undefined" ? self : window));

# ToolParamType Reference

Reference for the `ToolParamType` union and the extra fields each variant accepts.

| `type`    | Extra fields      | Notes                                                       |
| --------- | ----------------- | ----------------------------------------------------------- |
| `string`  | `enum`, `default` | Use `enum` for closed sets (e.g. `"read" \| "write"`)       |
| `number`  | `enum`, `default` | `enum` accepts `(string \| number)[]`                       |
| `boolean` | `default`         |                                                             |
| `object`  | `properties`      | Recursive — `properties` is `Record<string, ToolParam>`     |
| `array`   | `items`           | `items` is a single `ToolParam` describing element shape    |

All params accept an optional `description` — always set it; the LLM uses it to decide which tool to call and how to fill it.

`ToolParameters.required` is optional. Include only the keys that must be present; everything else is treated as optional by the model.

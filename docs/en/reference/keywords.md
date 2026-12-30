# Keywords

These words cannot name a variable, a function or a type. They can name a field, `event.type`, as in JavaScript.

## In use

| Keyword             | Purpose                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------- |
| `fn`                | declares a function                                                                      |
| `struct`            | declares a structure                                                                     |
| `enum`, `match`     | declare an enumeration, take a value apart ([enumerations](../guide/enums.md))           |
| `let`, `const`      | declare a variable, a constant                                                           |
| `export`, `import`  | show a declaration to other files, take one from a file ([modules](../guide/modules.md)) |
| `return`            | leaves a function, with its result                                                       |
| `if`, `else`        | chooses between two branches                                                             |
| `while`, `for`      | loops                                                                                    |
| `break`, `continue` | leave a loop, go to its next turn                                                        |
| `true`, `false`     | the two `bool` values                                                                    |
| `inout`, `sink`     | parameter conventions ([functions](../guide/functions.md#parameter-conventions))         |
| `impl`, `interface` | methods, interfaces ([methods and interfaces](../guide/methods.md))                      |
| `type`              | type aliases ([types](types.md#type-aliases))                                            |
| `async`, `await`    | asynchronous code, in managed modules ([managed modules](../guide/managed.md))           |

## Words that mean something in one place

These name a variable like any other word, and mean something only where nothing else could stand.

| Word       | Where                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| `of`       | in `for (const x of xs)`                                                                             |
| `parallel` | before `for`: [`parallel for`](../guide/control-flow.md#parallel-for)                                |
| `self`     | the first parameter of a method ([methods](../guide/methods.md))                                     |
| `test`     | before a text, `test "adds" { … }` ([decision 0040](../decisions/0040-tests.md))                     |
| `extern`   | before a text, `extern "date-fns" { … }` ([managed modules](../guide/managed.md#calling-javascript)) |

## Reserved

| Keyword | Why                                                     |
| ------- | ------------------------------------------------------- |
| `trait` | kept free: Peras calls them interfaces                  |
| `class` | refused on purpose: Peras uses structures and functions |

## Reserved with JavaScript

`case`, `catch`, `debugger`, `default`, `delete`, `do`, `extends`, `finally`, `function`, `implements`, `in`, `instanceof`, `new`, `null`, `package`, `private`, `protected`, `public`, `static`, `super`, `switch`, `this`, `throw`, `try`, `typeof`, `var`, `void`, `with` and `yield` name no variable, no function and no type ([E0102](../errors/E0102.md)). JavaScript reserves them, so no TypeScript program does it either; kept free here, a word can be given a meaning later without breaking a program ([decision 0096](../decisions/0096-what-a-version-may-change.md)). A field and a method may have any of them, as in JavaScript: `event.default`, `store.delete(id)`.

import createForm from "./FinalForm";

const onSubmitMock = (values, callback) => {};

describe("FinalForm.registerField", () => {
  it("should fix up field that is created by mutators", () => {
    const form = createForm({
      onSubmit: onSubmitMock,
      initialValues: {
        foo: "bar",
      },
      mutators: {
        setFieldState: (args, state) => {
          state.fields.foo = {
            active: false,
            afterSubmit: undefined,
            beforeSubmit: undefined,
            data: {},
            isEqual: (a, b) => a === b,
            lastFieldState: undefined,
            modified: true,
            modifiedSinceLastSubmit: false,
            name: "foo",
            touched: true,
            valid: true,
            validateFields: undefined,
            validators: {},
            validating: false,
            visited: true,
          };
        },
      },
    });
    form.mutators.setFieldState();
    const spy = jest.fn();
    form.registerField("foo", spy, { value: true });
    expect(typeof spy.mock.calls[0][0].blur).toBe("function");
    expect(typeof spy.mock.calls[0][0].focus).toBe("function");
    expect(typeof spy.mock.calls[0][0].change).toBe("function");
  });

  it("should allow registering fields with reserved property names like 'constructor'", () => {
    // Regression test for #489
    const form = createForm({
      onSubmit: onSubmitMock,
      destroyOnUnregister: true,
    });
    const spy = jest.fn();

    // Should not throw or cause weird prototype issues
    const unregister = form.registerField("constructor", spy, { value: true });

    expect(spy).toHaveBeenCalled();
    expect(spy.mock.calls[0][0]).toBeDefined();
    expect(spy.mock.calls[0][0].name).toBe("constructor");
    expect(typeof spy.mock.calls[0][0].blur).toBe("function");
    expect(typeof spy.mock.calls[0][0].focus).toBe("function");
    expect(typeof spy.mock.calls[0][0].change).toBe("function");

    // Should be able to change the value
    spy.mock.calls[0][0].change("test value");
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[1][0].value).toBe("test value");

    // Should be able to unregister
    unregister();
    expect(form.getState().values).toEqual({});
  });

  it("should fix up field even when blur/change/focus are explicitly set to null", () => {
    const form = createForm({
      onSubmit: onSubmitMock,
      initialValues: {
        foo: "bar",
      },
      mutators: {
        setFieldStateWithNull: (args, state) => {
          state.fields.foo = {
            active: false,
            afterSubmit: undefined,
            beforeSubmit: undefined,
            blur: null, // explicitly set to null
            change: null, // explicitly set to null
            focus: null, // explicitly set to null
            data: {},
            isEqual: (a, b) => a === b,
            lastFieldState: undefined,
            modified: true,
            modifiedSinceLastSubmit: false,
            name: "foo",
            touched: true,
            valid: true,
            validateFields: undefined,
            validators: {},
            validating: false,
            visited: true,
          };
        },
      },
    });
    form.mutators.setFieldStateWithNull();
    const spy = jest.fn();
    form.registerField("foo", spy, { value: true });
    expect(typeof spy.mock.calls[0][0].blur).toBe("function");
    expect(typeof spy.mock.calls[0][0].focus).toBe("function");
    expect(typeof spy.mock.calls[0][0].change).toBe("function");

    // Verify the functions actually work
    expect(() => spy.mock.calls[0][0].blur()).not.toThrow();
    expect(() => spy.mock.calls[0][0].focus()).not.toThrow();
    expect(() => spy.mock.calls[0][0].change("new value")).not.toThrow();
  });

  it("should fix up field when blur/change/focus are undefined", () => {
    const form = createForm({
      onSubmit: onSubmitMock,
      initialValues: {
        foo: "bar",
      },
      mutators: {
        setFieldStateWithUndefined: (args, state) => {
          state.fields.foo = {
            active: false,
            afterSubmit: undefined,
            beforeSubmit: undefined,
            blur: undefined, // explicitly set to undefined
            change: undefined, // explicitly set to undefined
            focus: undefined, // explicitly set to undefined
            data: {},
            isEqual: (a, b) => a === b,
            lastFieldState: undefined,
            modified: true,
            modifiedSinceLastSubmit: false,
            name: "foo",
            touched: true,
            valid: true,
            validateFields: undefined,
            validators: {},
            validating: false,
            visited: true,
          };
        },
      },
    });
    form.mutators.setFieldStateWithUndefined();
    const spy = jest.fn();
    form.registerField("foo", spy, { value: true });
    expect(typeof spy.mock.calls[0][0].blur).toBe("function");
    expect(typeof spy.mock.calls[0][0].focus).toBe("function");
    expect(typeof spy.mock.calls[0][0].change).toBe("function");
  });

  it("should not crash when unregistering renamed field (#191)", () => {
    const form = createForm({
      onSubmit: onSubmitMock,
      mutators: {
        renameField: ([oldName, newName], state) => {
          // Simulate a field rename by moving the field state
          if (state.fields[oldName]) {
            state.fields[newName] = {
              ...state.fields[oldName],
              name: newName,
            };
            delete state.fields[oldName];
          }
          if (state.fieldSubscribers[oldName]) {
            state.fieldSubscribers[newName] = state.fieldSubscribers[oldName];
            delete state.fieldSubscribers[oldName];
          }
        },
      },
    });

    // Register field with old name
    const spy = jest.fn();
    const unregister = form.registerField("oldName", spy, { value: true });

    // Rename the field
    form.mutators.renameField("oldName", "newName");

    // Unregister should not crash even though field was renamed
    // The old name no longer exists in state.fields
    expect(() => {
      unregister();
    }).not.toThrow();
  });

  it("should notify form listeners synchronously when a field is registered and unregistered", () => {
    const form = createForm<any>({ onSubmit: () => { } });
    const spy = jest.fn();
    form.subscribe(spy, { touched: true });
    expect(spy).toHaveBeenCalledTimes(1);

    const unregister = form.registerField("foo", () => { }, {});
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[1][0].touched).toEqual({ foo: false });

    unregister();
    expect(spy).toHaveBeenCalledTimes(3);
    expect(spy.mock.calls[2][0].touched).toEqual({});
  });

  it("should not republish other fields when registering a field changes no values", () => {
    const form = createForm<any>({ onSubmit: () => { } });
    form.registerField("foo", () => { }, {});
    const fooState = form.getFieldState("foo");
    const bar = jest.fn();

    form.registerField("bar", bar, { value: true });

    expect(bar).toHaveBeenCalledTimes(1);
    expect(form.getFieldState("foo")).toBe(fooState);
  });

  it("should notify other fields when registering a field changes values", () => {
    const form = createForm<any>({ onSubmit: () => { } });
    const parent = jest.fn();
    form.registerField("foo", parent, { value: true });
    expect(parent).toHaveBeenCalledTimes(1);

    form.registerField("foo.bar", () => { }, {}, { initialValue: "a" });
    expect(parent).toHaveBeenCalledTimes(2);
    expect(parent.mock.calls[1][0].value).toEqual({ bar: "a" });

    form.registerField("foo.baz", () => { }, {}, { defaultValue: "b" });
    expect(parent).toHaveBeenCalledTimes(3);
    expect(parent.mock.calls[2][0].value).toEqual({ bar: "a", baz: "b" });
  });

  it("should give other fields their async errors when registering a field re-runs validation", async () => {
    const form = createForm<any>({
      onSubmit: () => { },
      initialValues: { bar: "same" },
    });
    const foo = jest.fn();
    form.registerField("foo", foo, { error: true }, {
      getValidator: () => async () => "async error",
    });
    // same initialValue: validation runs again, but no values change
    form.registerField("bar", () => { }, {}, { initialValue: "same" });

    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(foo).toHaveBeenCalledTimes(2);
    expect(foo.mock.calls[1][0].error).toBe("async error");
  });
});

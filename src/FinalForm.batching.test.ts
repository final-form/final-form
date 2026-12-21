import createForm from "./FinalForm";

const onSubmitMock = (values, callback) => { };

describe("FinalForm.batching", () => {
  it("should not call form or field listeners during batch update", () => {
    const form = createForm({ onSubmit: onSubmitMock });
    const formListener = jest.fn();
    const firstField = jest.fn();
    const secondField = jest.fn();
    form.subscribe(formListener, { values: true });
    form.registerField("firstField", firstField, { value: true });
    form.registerField("secondField", secondField, { value: true });

    expect(formListener).toHaveBeenCalledTimes(1);
    expect(firstField).toHaveBeenCalledTimes(1);
    expect(secondField).toHaveBeenCalledTimes(1);

    // not in batch DOES notify
    form.change("firstField", "foo");
    expect(formListener).toHaveBeenCalledTimes(2);
    expect(firstField).toHaveBeenCalledTimes(2);
    expect(secondField).toHaveBeenCalledTimes(1);

    form.batch(() => {
      // Do a bunch of stuff
      form.focus("firstField");
      form.change("firstField", "what");
      form.blur("firstField");

      form.focus("secondField");
      form.change("secondField", "bar");
      form.blur("secondField");

      // No listeners called
      expect(formListener).toHaveBeenCalledTimes(2);
      expect(firstField).toHaveBeenCalledTimes(2);
      expect(secondField).toHaveBeenCalledTimes(1);
    });

    // NOW listeners are called
    expect(formListener).toHaveBeenCalledTimes(3);
    expect(firstField).toHaveBeenCalledTimes(3);
    expect(secondField).toHaveBeenCalledTimes(2);

    // not in batch DOES notify
    form.change("secondField", "cat");

    expect(formListener).toHaveBeenCalledTimes(4);
    expect(firstField).toHaveBeenCalledTimes(3);
    expect(secondField).toHaveBeenCalledTimes(3);
  });

  it("should only call listeners that need to be called after batch", () => {
    const form = createForm({ onSubmit: onSubmitMock });
    const formListener = jest.fn();
    const firstField = jest.fn();
    const secondField = jest.fn();
    form.subscribe(formListener, { values: true });
    form.registerField("firstField", firstField, { value: true });
    form.registerField("secondField", secondField, { value: true });

    expect(formListener).toHaveBeenCalledTimes(1);
    expect(firstField).toHaveBeenCalledTimes(1);
    expect(secondField).toHaveBeenCalledTimes(1);

    form.batch(() => {
      // only change one field
      form.focus("firstField");
      form.change("firstField", "what");
      form.blur("firstField");

      // No listeners called
      expect(formListener).toHaveBeenCalledTimes(1);
      expect(firstField).toHaveBeenCalledTimes(1);
      expect(secondField).toHaveBeenCalledTimes(1);
    });

    // only listeners that need to be are called
    expect(formListener).toHaveBeenCalledTimes(2);
    expect(firstField).toHaveBeenCalledTimes(2);
    expect(secondField).toHaveBeenCalledTimes(1); // not called
  });

  it("should perform batching correctly with nested batch calls", () => {
    const form = createForm({ onSubmit: onSubmitMock });
    const formListener = jest.fn();
    const firstField = jest.fn();
    const secondField = jest.fn();
    form.subscribe(formListener, { values: true });
    form.registerField("firstField", firstField, { value: true });
    form.registerField("secondField", secondField, { value: true });

    expect(formListener).toHaveBeenCalledTimes(1);
    expect(firstField).toHaveBeenCalledTimes(1);
    expect(secondField).toHaveBeenCalledTimes(1);

    form.batch(() => {
      form.batch(() => {
        // change a field
        form.focus("firstField");
        form.change("firstField", "what");
        form.blur("firstField");
      });

      form.batch(() => {
        // change it again
        form.focus("firstField");
        form.change("firstField", "the");
        form.blur("firstField");
      });

      form.batch(() => {
        // and a third time
        form.focus("firstField");
        form.change("firstField", "foo");
        form.blur("firstField");
      });

      // No listeners called
      expect(formListener).toHaveBeenCalledTimes(1);
      expect(firstField).toHaveBeenCalledTimes(1);
      expect(secondField).toHaveBeenCalledTimes(1);
    });

    // only listeners that need to be are called, and only once for the whole batch
    expect(formListener).toHaveBeenCalledTimes(2);
    expect(firstField).toHaveBeenCalledTimes(2);
    expect(secondField).toHaveBeenCalledTimes(1); // not called
  });

  it("should notify after a batch that does not trigger validation", () => {
    const form = createForm({ onSubmit: onSubmitMock });
    const formListener = jest.fn();
    const field = jest.fn();
    form.registerField("foo", field, { touched: true });
    form.subscribe(formListener, { touched: true });
    formListener.mockClear();
    field.mockClear();

    form.batch(() => {
      form.focus("foo");
      form.blur("foo");
    });

    expect(formListener).toHaveBeenCalledTimes(1);
    expect(formListener.mock.calls[0][0].touched).toEqual({ foo: true });
    expect(field).toHaveBeenCalledTimes(1);
    expect(field.mock.calls[0][0].touched).toBe(true);
  });

  it("should notify after a batched change when validateOnBlur is true", () => {
    const form = createForm({ onSubmit: onSubmitMock, validateOnBlur: true });
    const field = jest.fn();
    form.registerField("foo", field, { value: true });

    form.batch(() => form.change("foo", "bar"));

    expect(field).toHaveBeenCalledTimes(2);
    expect(field.mock.calls[1][0].value).toBe("bar");
  });

  it("should notify after a batch while validation is paused without preventing notifications", () => {
    const validate = jest.fn(() => ({}));
    const form = createForm({ onSubmit: onSubmitMock, validate });
    const field = jest.fn();
    form.registerField("foo", field, { value: true });
    form.pauseValidation(false);
    validate.mockClear();

    form.batch(() => form.change("foo", "bar"));

    expect(field).toHaveBeenCalledTimes(2);
    expect(validate).not.toHaveBeenCalled();
    expect(form.isValidationPaused()).toBe(true);

    form.resumeValidation();
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it("should keep validation paused when it is paused inside a batch", () => {
    const validate = jest.fn(() => ({}));
    const form = createForm({ onSubmit: onSubmitMock, validate });
    form.registerField("foo", () => { }, {});
    validate.mockClear();

    form.batch(() => {
      form.change("foo", "bar");
      form.pauseValidation();
    });

    expect(form.isValidationPaused()).toBe(true);
    expect(validate).not.toHaveBeenCalled();
    form.resumeValidation();
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it("should notify when validation is resumed inside a batch", () => {
    const form = createForm({ onSubmit: onSubmitMock });
    const field = jest.fn();
    form.registerField("foo", field, { value: true });
    form.pauseValidation();

    form.batch(() => {
      form.change("foo", "bar");
      form.resumeValidation();
    });

    expect(field).toHaveBeenCalledTimes(2);
    expect(field.mock.calls[1][0].value).toBe("bar");
  });

  it("should validate only once, with the final values, for nested batches", () => {
    const validate = jest.fn((values: any) =>
      values.foo === "bad" ? { foo: "error" } : {},
    );
    const form = createForm<any>({ onSubmit: onSubmitMock, validate });
    form.registerField("foo", () => { }, {});
    validate.mockClear();

    form.batch(() => {
      form.change("foo", "good");
      form.batch(() => form.change("foo", "bad"));
      expect(validate).not.toHaveBeenCalled();
    });

    expect(validate).toHaveBeenCalledTimes(1);
    expect(form.getState().errors).toEqual({ foo: "error" });
  });

  it("should respect validateFields unless several fields changed in the batch", () => {
    const form = createForm<any>({ onSubmit: onSubmitMock });
    const validators = { foo: jest.fn(), bar: jest.fn(), baz: jest.fn() };
    Object.keys(validators).forEach((name) =>
      form.registerField(name, () => { }, {}, {
        getValidator: () => validators[name],
        validateFields: [],
      }),
    );
    jest.clearAllMocks();

    form.batch(() => {
      form.change("foo", "a");
      form.change("foo", "b");
    });
    expect(validators.foo).toHaveBeenCalledTimes(1);
    expect(validators.bar).not.toHaveBeenCalled();

    form.batch(() => {
      form.change("foo", "c");
      form.change("bar", "c");
    });
    expect(validators.foo).toHaveBeenCalledTimes(2);
    expect(validators.bar).toHaveBeenCalledTimes(1);
  });

  it("should not submit invalid values changed in the same batch", () => {
    const onSubmit = jest.fn();
    const form = createForm<any>({
      onSubmit,
      validate: (values) => (values.foo === "bad" ? { foo: "error" } : {}),
    });
    form.registerField("foo", () => { }, {});

    form.batch(() => {
      form.change("foo", "bad");
      form.submit();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(form.getState().submitFailed).toBe(true);
  });

  it("should recover and notify when the batch function throws", () => {
    const form = createForm({ onSubmit: onSubmitMock });
    const field = jest.fn();
    form.registerField("foo", field, { value: true });

    expect(() =>
      form.batch(() => {
        form.change("foo", "bar");
        throw new Error("oops");
      }),
    ).toThrow("oops");
    expect(field).toHaveBeenCalledTimes(2);

    form.change("foo", "baz");
    expect(field).toHaveBeenCalledTimes(3);
  });

  it("should submit valid values changed in the same batch", () => {
    const onSubmit = jest.fn();
    const form = createForm<any>({
      onSubmit,
      initialValues: { foo: "bad" },
      validate: (values) => (values.foo === "bad" ? { foo: "error" } : {}),
    });
    form.registerField("foo", () => { }, {});

    form.batch(() => {
      form.change("foo", "good");
      form.submit();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toEqual({ foo: "good" });
    expect(form.getState().submitSucceeded).toBe(true);
  });

  it("should run async validation once per batch and notify with the result", async () => {
    const validator = jest.fn(async (value) =>
      value === "bad" ? "async error" : undefined,
    );
    const form = createForm<any>({ onSubmit: onSubmitMock });
    const field = jest.fn();
    form.registerField("foo", field, { error: true }, {
      getValidator: () => validator,
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    validator.mockClear();
    field.mockClear();

    form.batch(() => {
      form.change("foo", "good");
      form.change("foo", "bad");
    });
    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(validator).toHaveBeenCalledTimes(1);
    expect(field).toHaveBeenCalledTimes(1);
    expect(field.mock.calls[0][0].error).toBe("async error");
  });

  it("should validate changes made before the batch function throws", () => {
    const onSubmit = jest.fn();
    const validate = jest.fn((values: any) =>
      values.foo === "bad" ? { foo: "error" } : {},
    );
    const form = createForm<any>({ onSubmit, validate });
    form.registerField("foo", () => { }, {});
    validate.mockClear();

    expect(() =>
      form.batch(() => {
        form.change("foo", "bad");
        throw new Error("oops");
      }),
    ).toThrow("oops");
    expect(validate).toHaveBeenCalledTimes(1);
    expect(form.getState().errors).toEqual({ foo: "error" });

    form.submit();
    expect(onSubmit).not.toHaveBeenCalled();

    // nothing is left over to validate
    form.resumeValidation();
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it("should not notify form listeners after a batch while notifications are prevented", () => {
    const form = createForm<any>({ onSubmit: onSubmitMock });
    const formListener = jest.fn();
    form.registerField("foo", () => { }, {});
    form.subscribe(formListener, { values: true });
    form.pauseValidation();

    form.batch(() => form.change("foo", "bar"));
    expect(formListener).toHaveBeenCalledTimes(1);

    form.resumeValidation();
    expect(formListener).toHaveBeenCalledTimes(2);
    expect(formListener.mock.calls[1][0].values).toEqual({ foo: "bar" });
  });

  it("should wait for async validation when submitting in a batch, without notifying early", async () => {
    const onSubmit = jest.fn();
    const form = createForm<any>({ onSubmit });
    const field = jest.fn();
    form.registerField("foo", field, { value: true, error: true }, {
      getValidator: () => async (value) =>
        value === "bad" ? "async error" : undefined,
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    field.mockClear();

    let submission: Promise<any> | undefined;
    form.batch(() => {
      form.change("foo", "bad");
      submission = form.submit();
      expect(field).not.toHaveBeenCalled();
    });
    await submission;

    expect(onSubmit).not.toHaveBeenCalled();
    expect(form.getState().errors).toEqual({ foo: "async error" });
    expect(form.getState().submitFailed).toBe(true);
  });

  it("should publish async validation started by a blocked submit in a batch", async () => {
    let resolveValidator: (error?: string) => void = () => { };
    const onSubmit = jest.fn();
    const form = createForm<any>({ onSubmit });
    const field = jest.fn();
    form.registerField("required", () => { }, {}, {
      getValidator: () => (value) => (value ? undefined : "required"),
    });
    form.registerField("foo", field, { validating: true, error: true }, {
      getValidator: () => (value) =>
        value
          ? new Promise((resolve) => {
            resolveValidator = resolve;
          })
          : undefined,
    });
    field.mockClear();

    form.batch(() => {
      form.change("foo", "bar");
      form.submit();
      expect(field).not.toHaveBeenCalled();
    });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(form.getFieldState("foo")?.validating).toBe(true);

    resolveValidator("async error");
    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(form.getFieldState("foo")?.validating).toBe(false);
    expect(form.getFieldState("foo")?.error).toBe("async error");
    expect(field).toHaveBeenCalledTimes(2);
    expect(field.mock.calls[1][0]).toMatchObject({
      validating: false,
      error: "async error",
    });
  });
});

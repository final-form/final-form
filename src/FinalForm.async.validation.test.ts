import createForm from "./FinalForm";
import { ARRAY_ERROR } from "./constants";

const onSubmitMock = (values: any) => { };

describe("FinalForm.async.validation", () => {
  it("should handle async field registration with form-level validation", (done) => {
    const form = createForm({
      onSubmit: onSubmitMock,
      validate: (values) => {
        const errors: any = {};
        if (!values.username) {
          errors.username = "Required";
        }
        return errors;
      }
    });

    const spy = jest.fn();

    form.registerField("username", spy, { error: true, value: true }, { async: true });

    setTimeout(() => {
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].error).toBe("Required");
      expect(spy.mock.calls[0][0].value).toBeUndefined();
      done();
    }, 10);
  });

  it("should handle async field registration with field-level validation", (done) => {
    const form = createForm({ onSubmit: onSubmitMock });
    const spy = jest.fn();

    form.registerField(
      "email",
      spy,
      { error: true, value: true },
      {
        async: true,
        getValidator: () => (value: any) => {
          if (!value) return "Required";
          if (!value.includes("@")) return "Invalid email";
          return undefined;
        }
      }
    );

    setTimeout(() => {
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].error).toBe("Required");

      // Test changing value
      const { change } = spy.mock.calls[0][0];
      change("invalid");

      setTimeout(() => {
        expect(spy).toHaveBeenCalledTimes(2);
        expect(spy.mock.calls[1][0].error).toBe("Invalid email");

        change("valid@email.com");

        setTimeout(() => {
          expect(spy).toHaveBeenCalledTimes(3);
          expect(spy.mock.calls[2][0].error).toBeUndefined();
          done();
        }, 10);
      }, 10);
    }, 10);
  });

  it("should handle async field registration with async validation", (done) => {
    const form = createForm({ onSubmit: onSubmitMock });
    const spy = jest.fn();

    form.registerField(
      "asyncField",
      spy,
      { error: true, value: true, validating: true },
      {
        async: true,
        getValidator: () => (value: any) => {
          return new Promise((resolve) => {
            setTimeout(() => {
              resolve(value ? undefined : "Async validation failed");
            }, 20);
          });
        }
      }
    );

    setTimeout(() => {
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].validating).toBe(true);

      // Wait for async validation to complete
      setTimeout(() => {
        expect(spy).toHaveBeenCalledTimes(2);
        expect(spy.mock.calls[1][0].validating).toBe(false);
        expect(spy.mock.calls[1][0].error).toBe("Async validation failed");
        done();
      }, 50);
    }, 10);
  });

  it("should handle silent async field registration", (done) => {
    const form = createForm({ onSubmit: onSubmitMock });
    const formSpy = jest.fn();
    const fieldSpy = jest.fn();

    form.subscribe(formSpy, { values: true });
    expect(formSpy).toHaveBeenCalledTimes(1);

    form.registerField(
      "silentField",
      fieldSpy,
      { value: true },
      {
        async: true,
        silent: true,
        initialValue: "test"
      }
    );

    // Form listener should not be called for silent registration
    expect(formSpy).toHaveBeenCalledTimes(1);

    setTimeout(() => {
      expect(fieldSpy).toHaveBeenCalledTimes(1);
      expect(fieldSpy.mock.calls[0][0].value).toBe("test");
      // Form listener still should not have been called
      expect(formSpy).toHaveBeenCalledTimes(1);
      done();
    }, 10);
  });

  it("should handle async field registration with validateFields", (done) => {
    const form = createForm({ onSubmit: onSubmitMock });
    const fooSpy = jest.fn();
    const barSpy = jest.fn();

    // Register foo field with validateFields pointing to bar
    form.registerField(
      "foo",
      fooSpy,
      { error: true },
      {
        async: true,
        validateFields: ["bar"],
        getValidator: () => (value: any) => value ? undefined : "Foo required"
      }
    );

    // Register bar field
    form.registerField(
      "bar",
      barSpy,
      { error: true },
      {
        async: true,
        getValidator: () => (value: any) => value ? undefined : "Bar required"
      }
    );

    setTimeout(() => {
      expect(fooSpy).toHaveBeenCalledTimes(1);
      expect(barSpy).toHaveBeenCalledTimes(1);
      expect(fooSpy.mock.calls[0][0].error).toBe("Foo required");
      expect(barSpy.mock.calls[0][0].error).toBe("Bar required");

      // Change foo value - should validate foo field
      const { change } = fooSpy.mock.calls[0][0];
      change("foo value");

      setTimeout(() => {
        // Foo should have been re-validated
        expect(fooSpy).toHaveBeenCalledTimes(2);
        expect(fooSpy.mock.calls[1][0].error).toBeUndefined();
        done();
      }, 10);
    }, 10);
  });

  it("should publish a field's completed validation while another field is still validating", async () => {
    const form = createForm<any>({ onSubmit: () => { } });
    const resolvers: Record<string, (error?: string) => void> = {};
    const flush = () => new Promise((resolve) => setTimeout(resolve, 5));
    const a = jest.fn();
    const register = (name: string, subscriber: () => void) =>
      form.registerField(name, subscriber, { validating: true }, {
        validateFields: [],
        getValidator: () => (value) =>
          value
            ? new Promise((resolve) => {
              resolvers[name] = resolve;
            })
            : undefined,
      });
    register("a", a);
    register("b", () => { });

    form.change("a", "1");
    form.change("b", "1");
    expect(form.getFieldState("a")!.validating).toBe(true);

    // b's run did not validate a, so a's result still counts
    resolvers.a("a error");
    await flush();
    expect(a.mock.calls.map(([state]) => state.validating)).toEqual([false, true, false]);
    expect(form.getFieldState("a")!.validating).toBe(false);
    expect(form.getFieldState("b")!.validating).toBe(true);
    expect(form.getState().validating).toBe(true);
    expect(form.getState().errors).toEqual({ a: "a error" });

    resolvers.b();
    await flush();
    expect(form.getState().errors).toEqual({ a: "a error" });
    expect(form.getFieldState("b")!.validating).toBe(false);
    expect(form.getState().validating).toBe(false);
    expect(a).toHaveBeenCalledTimes(3);
  });

  describe("overlapping validation runs", () => {
    const flush = () => new Promise((resolve) => setTimeout(resolve, 5));
    const setup = (validateFieldsOfB: string[]) => {
      const onSubmit = jest.fn();
      const form = createForm<any>({ onSubmit });
      const resolvers: Record<string, ((error?: string) => void)[]> = { a: [], b: [] };
      const register = (name: string, validateFields: string[]) =>
        form.registerField(name, () => { }, {}, {
          validateFields,
          getValidator: () => (value) =>
            value
              ? new Promise((resolve) => {
                resolvers[name].push(resolve);
              })
              : undefined,
        });
      register("a", []);
      register("b", validateFieldsOfB);
      return { form, onSubmit, resolvers };
    };

    it("should keep a field's async error when a newer run did not validate that field", async () => {
      const { form, onSubmit, resolvers } = setup([]);
      form.change("a", "1");
      form.change("b", "1");
      form.submit();

      // the newer run completes first
      resolvers.b[0]();
      await flush();
      resolvers.a[0]("a error");
      await flush();

      expect(form.getState().errors).toEqual({ a: "a error" });
      expect(form.getState().valid).toBe(false);
      expect(form.getState().submitFailed).toBe(true);
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("should ignore a field's async error when a newer run validated that field", async () => {
      const { form, resolvers } = setup(["a"]);
      form.change("a", "1");
      form.change("b", "1");
      expect(resolvers.a).toHaveLength(2);

      resolvers.a[1]();
      resolvers.b[0]();
      await flush();
      resolvers.a[0]("outdated error");
      await flush();

      expect(form.getState().errors).toEqual({});
      expect(form.getState().valid).toBe(true);
    });

    it("should ignore a late result from a validator removed silently", async () => {
      const form = createForm<any>({ onSubmit: () => { } });
      const resolvers: ((error?: string) => void)[] = [];
      const asyncValidator = () => (value) =>
        value
          ? new Promise((resolve) => {
            resolvers.push(resolve);
          })
          : undefined;
      form.registerField("a", () => { }, {}, { validateFields: [], getValidator: asyncValidator });
      const unregister = form.registerField("a", () => { }, {}, {
        silent: true,
        validateFields: [],
        getValidator: asyncValidator,
      });
      form.registerField("b", () => { }, {}, { validateFields: [] });
      form.change("a", "1");
      form.change("b", "1");
      unregister();

      // the removed validator resolves last; the remaining one has no error
      resolvers[0]();
      resolvers[1]("removed error");
      await flush();
      expect(form.getState().errors).toEqual({});
    });

    it("should keep a late result from a validator that is still registered", async () => {
      const form = createForm<any>({ onSubmit: () => { } });
      let resolve: (error?: string) => void = () => { };
      form.registerField("a", () => { }, {}, {
        validateFields: [],
        getValidator: () => (value) =>
          value
            ? new Promise((r) => {
              resolve = r;
            })
            : undefined,
      });
      const unregister = form.registerField("a", () => { }, {}, {
        silent: true,
        validateFields: [],
        getValidator: () => () => undefined,
      });
      form.registerField("b", () => { }, {}, { validateFields: [] });
      form.change("a", "1");
      form.change("b", "1");
      unregister();

      resolve("a error");
      await flush();
      expect(form.getState().errors).toEqual({ a: "a error" });
    });

    it("should keep a newer child error when an older parent result arrives", async () => {
      const form = createForm<any>({ onSubmit: () => { } });
      let resolve: (error?: any) => void = () => { };
      form.registerField("items", () => { }, {}, {
        validateFields: [],
        getValidator: () => (value) =>
          value
            ? new Promise((r) => {
              resolve = r;
            })
            : undefined,
      });
      const child = jest.fn();
      form.registerField("items[0]", child, { error: true }, {
        validateFields: [],
        getValidator: () => (value) => (value ? undefined : "Required"),
      });
      form.change("items", ["x"]);
      form.change("items[0]", undefined);

      const arrayError: any = [];
      arrayError[ARRAY_ERROR] = "Too few";
      resolve(arrayError);
      await flush();

      const errors = form.getState().errors as any;
      expect(errors.items[0]).toBe("Required");
      expect(errors.items[ARRAY_ERROR]).toBe("Too few");
      expect(form.getFieldState("items[0]")!.error).toBe("Required");
    });

    it("should not restore an outdated child error when an older parent result arrives", async () => {
      const form = createForm<any>({ onSubmit: () => { } });
      let resolve: (error?: any) => void = () => { };
      form.registerField("items", () => { }, {}, {
        validateFields: [],
        getValidator: () => (value) =>
          value
            ? new Promise((r) => {
              resolve = r;
            })
            : undefined,
      });
      form.registerField("items[0]", () => { }, { error: true }, {
        validateFields: [],
        getValidator: () => (value) => (value ? undefined : "Required"),
      });
      form.change("items", [""]);
      form.change("items[0]", "fixed");

      resolve(["Required"]);
      await flush();

      expect(form.getFieldState("items[0]")!.error).toBeUndefined();
      expect(form.getState().valid).toBe(true);
    });

    it("should not apply a cached error from a removed validator when validation completes", async () => {
      const form = createForm<any>({ onSubmit: () => { } });
      let resolve: (error?: string) => void = () => { };
      const unregisterV1 = form.registerField("a", () => { }, {}, {
        silent: true,
        getValidator: () => (value) => (value ? "X" : undefined),
      });
      const unregisterV2 = form.registerField("a", () => { }, {}, {
        silent: true,
        getValidator: () => (value) =>
          value
            ? new Promise((r) => {
              resolve = r;
            })
            : undefined,
      });
      form.registerField("a", () => { }, {}, {
        getValidator: () => () => undefined,
      });
      form.change("a", "1");
      expect(form.getState().errors).toEqual({ a: "X" });
      unregisterV1();
      unregisterV2();

      resolve();
      await flush();
      expect(form.getState().errors).toEqual({});
    });
  });
});

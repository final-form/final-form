import createForm from "./FinalForm";

describe("FinalForm.keepDirtyOnReinitialize - Issue #366", () => {
  it("should update pristine array child fields when keepDirtyOnReinitialize is true", () => {
    const form = createForm({
      onSubmit: () => {},
      initialValues: {
        customers: [
          { firstName: "John", lastName: "Doe" },
          { firstName: "Jane", lastName: "Smith" },
        ],
      },
      keepDirtyOnReinitialize: true,
    });

    // Register array field (like final-form-arrays does)
    form.registerField("customers", () => {}, { value: true });

    // Register individual child fields
    let firstName0State: any;
    form.registerField(
      "customers[0].firstName",
      (state) => {
        firstName0State = state;
      },
      { value: true },
    );

    let lastName1State: any;
    form.registerField(
      "customers[1].lastName",
      (state) => {
        lastName1State = state;
      },
      { value: true },
    );

    // Modify one child field
    form.change("customers[0].firstName", "Modified");
    expect(firstName0State.value).toBe("Modified");

    // Initialize with new data
    form.initialize({
      customers: [
        { firstName: "NewJohn", lastName: "NewDoe" },
        { firstName: "NewJane", lastName: "NewSmith" },
      ],
    });

    // The modified field should keep its dirty value
    expect(firstName0State.value).toBe("Modified");

    // But the pristine field should update to new initial value
    expect(lastName1State.value).toBe("NewSmith");
  });
});

describe("FinalForm.keepDirtyOnReinitialize - Issue #562", () => {
  it("should keep the unregistered fields of an added dirty array row", () => {
    const form = createForm({
      onSubmit: () => {},
      initialValues: {
        links: [{ platform: "A", url: "a" }],
      },
      keepDirtyOnReinitialize: true,
    });

    form.registerField("links", () => {}, {});
    form.registerField("links[0].url", () => {}, {});

    // The user adds a row, but only its `url` has an input.
    form.change("links", [
      { platform: "A", url: "a" },
      { platform: "B", url: "" },
    ]);
    form.registerField("links[1].url", () => {}, {});
    form.change("links[1].url", "b");

    form.initialize({
      links: [{ platform: "A", url: "a" }],
      videos: [],
    });

    expect(form.getState().values.links).toStrictEqual([
      { platform: "A", url: "a" },
      { platform: "B", url: "b" },
    ]);
  });

  it("should keep a removed array row removed", () => {
    const form = createForm({
      onSubmit: () => {},
      initialValues: {
        links: [
          { platform: "A", url: "a" },
          { platform: "B", url: "b" },
        ],
      },
      keepDirtyOnReinitialize: true,
    });

    form.registerField("links", () => {}, {});
    form.registerField("links[0].url", () => {}, {});
    form.registerField("links[1].url", () => {}, {});

    form.change("links", [{ platform: "B", url: "b" }]);

    form.initialize({
      links: [
        { platform: "A", url: "a" },
        { platform: "B", url: "b" },
      ],
      videos: [],
    });

    expect(form.getState().values.links).toStrictEqual([
      { platform: "B", url: "b" },
    ]);
  });

  it("should preserve dirty descendants when a pristine parent is restored", () => {
    const onSubmit = jest.fn();
    const form = createForm({
      onSubmit,
      initialValues: {
        group: { row: { id: 1, text: "old", server: "old" } },
      },
      keepDirtyOnReinitialize: true,
    });

    form.registerField("group", () => {}, {});
    form.registerField(
      "group.row",
      () => {},
      {},
      {
        isEqual: (a: any, b: any) => a?.id === b?.id,
      },
    );
    let textState: any;
    form.registerField(
      "group.row.text",
      (state) => {
        textState = state;
      },
      { value: true },
    );

    form.change("group.row.text", "edited");
    form.initialize({
      group: { row: { id: 1, text: "server", server: "new" } },
    });

    expect(textState.value).toBe("edited");
    const expected = { id: 1, text: "edited", server: "new" };
    expect(form.getState().values.group.row).toStrictEqual(expected);

    form.submit();
    expect(onSubmit.mock.calls[0][0].group.row).toStrictEqual(expected);
  });

  it.each([true, false])(
    "updates a pristine child inside a dirty array (child registered first: %s)",
    (childFirst) => {
      const name = "group.row.links[0].name";
      const form = createForm({
        onSubmit: () => {},
        initialValues: {
          group: { row: { id: 1, links: [{ name: "old", meta: "old" }] } },
        },
        keepDirtyOnReinitialize: true,
      });

      form.registerField("group", () => {}, {});
      const registerRow = () =>
        form.registerField(
          "group.row",
          () => {},
          {},
          {
            isEqual: (a: any, b: any) => a?.id === b?.id,
          },
        );
      if (!childFirst) registerRow();
      form.registerField("group.row.links", () => {}, {});
      form.registerField(name, () => {}, { pristine: true });
      if (childFirst) registerRow();

      form.change("group.row.links", [{ name: "old", meta: "edited" }]);
      form.initialize({
        group: { row: { id: 2, links: [{ name: "new", meta: "server" }] } },
      });

      expect(form.getState().values.group.row).toStrictEqual({
        id: 2,
        links: [{ name: "new", meta: "edited" }],
      });
      expect(form.getFieldState(name)?.pristine).toBe(true);
    },
  );

  it("should not restore a removed row when its incoming child is defined", () => {
    const form = createForm({
      onSubmit: () => {},
      initialValues: {
        links: [{ platform: "A" }, { platform: "B" }],
      },
      keepDirtyOnReinitialize: true,
    });

    form.registerField("links", () => {}, {});
    form.registerField("links[1].url", () => {}, {});

    form.change("links", [{ platform: "A" }]);
    form.initialize({
      links: [{ platform: "A" }, { platform: "B", url: "server" }],
    });

    expect(form.getState().values.links).toStrictEqual([{ platform: "A" }]);
  });

  it("should not extend a shortened array when restoring an absent pristine child", () => {
    const form = createForm({
      onSubmit: () => {},
      initialValues: {
        links: [{ platform: "A", url: "a" }, { platform: "B" }],
      },
      keepDirtyOnReinitialize: true,
    });

    form.registerField("links", () => {}, {});
    form.registerField("links[0].url", () => {}, {});
    form.registerField("links[1].url", () => {}, {});

    form.change("links", [{ platform: "A", url: "a" }]);
    form.initialize({ links: [{ platform: "A", url: "a" }] });

    expect(form.getState().values.links).toStrictEqual([
      { platform: "A", url: "a" },
    ]);
  });
});

import { expect, it } from "vitest";
import { NextRequest } from "next/server";
import { sameOrigin } from "../lib/http";
it("accepts exact same-origin JSON on a loopback IP despite NextURL normalization", () => {
  const request = new NextRequest("http://127.0.0.1:3100/api/send", {
    headers: {
      host: "127.0.0.1:3100",
      origin: "http://127.0.0.1:3100",
      "content-type": "application/json",
    },
  });
  expect(() => sameOrigin(request)).not.toThrow();
});
it("rejects cross-origin and missing-origin writes", () => {
  for (const origin of ["https://other.example", "http://wallet.example"]) {
    expect(() =>
      sameOrigin(
        new NextRequest("https://wallet.example/api/send", {
          headers: {
            host: "wallet.example",
            origin,
            "content-type": "application/json",
          },
        }),
      ),
    ).toThrow("refresh");
  }
  expect(() =>
    sameOrigin(new NextRequest("https://wallet.example/api/send")),
  ).toThrow("refresh");
});
it("rejects non-JSON requests", () => {
  expect(() =>
    sameOrigin(
      new NextRequest("https://wallet.example/api/send", {
        headers: {
          host: "wallet.example",
          origin: "https://wallet.example",
          "content-type": "text/plain",
        },
      }),
    ),
  ).toThrow("JSON");
});

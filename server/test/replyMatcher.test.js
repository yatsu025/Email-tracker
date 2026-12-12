import "./setup.js";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { simpleParser } from "mailparser";
import { classifyMessage } from "../src/services/replyMatcher.js";

const parse = (raw) => simpleParser(raw.replace(/\n/g, "\r\n"));

describe("classifyMessage", () => {
  it("recognises a reply and collects the referenced Message-IDs", async () => {
    const info = classifyMessage(await parse(`From: Friend <Friend@Test.com>
Subject: Re: Hello there
In-Reply-To: <abc@mail.test>
References: <first@mail.test> <abc@mail.test>
Message-ID: <r1@mail.test>

Thanks!`));
    assert.equal(info.from, "friend@test.com");
    assert.equal(info.isBounce, false);
    assert.equal(info.isAutoReply, false);
    assert.deepEqual(info.messageIds.sort(), ["<abc@mail.test>", "<first@mail.test>"]);
    assert.equal(info.subjectKey, "hello there");
  });

  it("recognises a bounce and finds the Message-ID quoted in its body", async () => {
    const info = classifyMessage(await parse(`From: Mail Delivery Subsystem <mailer-daemon@googlemail.com>
Subject: Delivery Status Notification (Failure)
Message-ID: <b1@mail.test>

Your message could not be delivered.
Original Message-ID: <sent-1@mail.test>`));
    assert.equal(info.isBounce, true);
    assert.deepEqual(info.messageIds, ["<sent-1@mail.test>"]);
  });

  it("flags out-of-office style messages so they are not counted as replies", async () => {
    const byHeader = classifyMessage(await parse(`From: Boss <boss@test.com>
Subject: Re: Hello
Auto-Submitted: auto-replied
Message-ID: <a1@mail.test>

I am away.`));
    const bySubject = classifyMessage(await parse(`From: Boss <boss@test.com>
Subject: Automatic reply: Hello
Message-ID: <a2@mail.test>

I am away.`));
    assert.equal(byHeader.isAutoReply, true);
    assert.equal(bySubject.isAutoReply, true);
  });
});

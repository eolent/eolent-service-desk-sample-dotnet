using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Eolent.Kernel.Mail;

namespace Eolent.Samples.ServiceDesk;

/// <summary>
/// The mail sender of the sample: it keeps what the modules queue in memory and shows it at <c>/dev/outbox</c>, so the walk through needs no mail server. A real application registers the mail module and a
/// provider instead. What is kept is lost when the host stops.
/// </summary>
internal sealed class DevOutbox : IMailSender
{
    private readonly List<MailMessage> _sent = [];

    public IReadOnlyList<MailMessage> Sent
    {
        get
        {
            lock (_sent)
            {
                return [.. _sent];
            }
        }
    }

    public Task<MailQueueResult> QueueAsync(MailMessage message, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(message);
        message.Validate();
        lock (_sent)
        {
            if (_sent.Any(m => m.Key == message.Key))
            {
                return Task.FromResult(MailQueueResult.AlreadyQueued);
            }

            _sent.Add(message);
        }

        return Task.FromResult(MailQueueResult.Queued);
    }
}

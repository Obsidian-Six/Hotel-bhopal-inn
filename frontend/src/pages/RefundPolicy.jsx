import SiteLayout from '@/site/SiteLayout';
import useSeo from '@/site/useSeo';
import { ShieldCheck, Mail, Globe, BadgePercent, XCircle, RotateCcw, AlertTriangle, HelpCircle, FileText } from 'lucide-react';

const RefundPolicy = () => {
  useSeo({ title: 'Refund & Cancellation Policy | Hotel Bhopal Inn', description: 'Cancellation and refund rules for stays at Hotel Bhopal Inn, Bhopal.', path: '/refund' });
  return (
    <SiteLayout>
      <div className="policy pt-16 sm:pt-24 pb-24">
        <div className="wrap-narrow">
          {/* Header Banner */}
          <div className="text-center mb-16">
            <div className="w-16 h-16 bg-sand rounded-full flex items-center justify-center mx-auto mb-6">
              <RotateCcw className="text-clay" size={32} />
            </div>
            <h1 className="display-lg text-ink mb-4">
              Refund & <span className="text-clay">Cancellation</span>
            </h1>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">
              Effective Date: May 18, 2026 | Hotel Bhopal Inn
            </p>
          </div>

          {/* Intro Card */}
          <div className="bg-white border border-line p-8 md:p-10 mb-12 rounded-[28px]">
            <p className="text-ink text-sm md:text-base font-medium leading-relaxed italic">
              Welcome to Hotel Bhopal Inn by Ten On Ten Stays. We are committed to providing a seamless and transparent booking experience for all our guests. This Refund & Cancellation Policy outlines the terms and conditions applicable to all reservations made directly through our website, booking platforms, or through our reservation team.
            </p>
            <p className="text-ink text-sm md:text-base font-semibold leading-relaxed mt-4">
              By confirming a reservation with Hotel Bhopal Inn by Ten On Ten Stays, guests acknowledge and agree to the policies stated below.
            </p>
          </div>

          {/* Detailed Policy Sections */}
          <div className="space-y-12 bg-white border border-line p-8 md:p-12 rounded-[28px]">
            
            {/* Section 1 */}
            <section className="space-y-4">
              <h2 className="text-xl font-display font-normal text-ink flex items-center gap-3 border-b border-slate-100 pb-3">
                <span className="text-clay">1.</span> Cancellation Policy
              </h2>
              <div className="bg-emerald-50 border border-emerald-100 p-6 rounded-sm mb-4">
                <h3 className="text-xs font-black uppercase text-emerald-800 tracking-widest mb-2 flex items-center gap-2">
                  <BadgePercent size={16} /> Free Cancellation Eligibility
                </h3>
                <p className="text-emerald-700 text-xs font-bold uppercase tracking-wider leading-relaxed">
                  Guests are eligible for a 100% refund of the booking amount if the reservation is canceled 6 or more days prior to the scheduled check-in date.
                </p>
              </div>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                The cancellation request must be submitted through the same platform used for the reservation or directly through our official support channels. Once the cancellation request is verified and approved, the refund process will be initiated accordingly.
              </p>
            </section>

            {/* Section 2 */}
            <section className="space-y-4">
              <h2 className="text-xl font-display font-normal text-ink flex items-center gap-3 border-b border-slate-100 pb-3">
                <span className="text-clay">2.</span> Non-Refundable Period
              </h2>
              <div className="bg-red-50 border border-red-100 p-6 rounded-sm mb-4">
                <h3 className="text-xs font-black uppercase text-red-800 tracking-widest mb-2 flex items-center gap-2">
                  <XCircle size={16} /> Strict 6-Day Cancellation Policy
                </h3>
                <p className="text-red-700 text-xs font-bold uppercase tracking-wider leading-relaxed">
                  Reservations cannot be canceled within 6 days of the check-in date and will be considered non-refundable.
                </p>
              </div>
              
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                During this period:
              </p>
              <ul className="space-y-3 text-xs font-bold text-slate-600 uppercase tracking-wider list-disc list-inside pl-4 leading-relaxed">
                <li>No refund will be issued for cancellation requests.</li>
                <li>No partial refund will be applicable for unused nights or early check-outs.</li>
                <li>Amendments such as date changes, room modifications, or reduction in stay duration may not be accepted.</li>
                <li>Failure to arrive at the property on the scheduled check-in date (“No Show”) will result in complete forfeiture of the booking amount.</li>
              </ul>
              
              <div className="bg-[#FDFBF7] border-l-2 border-[#BFA37E] p-4 mt-4">
                <p className="text-[11px] text-slate-400 font-bold uppercase tracking-widest leading-relaxed">
                  This policy is implemented to manage room inventory, operational commitments, staffing, and reservation planning effectively.
                </p>
              </div>
            </section>

            {/* Section 3 */}
            <section className="space-y-4">
              <h2 className="text-xl font-display font-normal text-ink flex items-center gap-3 border-b border-slate-100 pb-3">
                <span className="text-clay">3.</span> Booking Amendments & Rescheduling
              </h2>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                Requests related to:
              </p>
              <ul className="space-y-2 text-xs font-bold text-slate-600 uppercase tracking-wider list-disc list-inside pl-4 leading-relaxed">
                <li>Change of check-in or check-out dates</li>
                <li>Room category changes</li>
                <li>Guest detail modifications</li>
                <li>Stay duration adjustments</li>
              </ul>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                will be subject to room availability and management approval.
              </p>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                Any amendment request made within the 6-day non-refundable period may be denied or treated as a cancellation request. Additional charges may also apply based on revised tariffs, seasonal pricing, or availability.
              </p>
            </section>

            {/* Section 4 */}
            <section className="space-y-4">
              <h2 className="text-xl font-display font-normal text-ink flex items-center gap-3 border-b border-slate-100 pb-3">
                <span className="text-clay">4.</span> Refund Processing Timeline
              </h2>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                For eligible cancellations:
              </p>
              <ul className="space-y-3 text-xs font-bold text-slate-600 uppercase tracking-wider list-disc list-inside pl-4 leading-relaxed">
                <li>Refunds will be processed through the original mode of payment used during booking.</li>
                <li>The standard processing time may vary between 7–14 business days, depending on the payment gateway, bank processing timelines, or third-party booking platforms.</li>
                <li>Transaction charges, payment gateway fees, or currency conversion fees charged by financial institutions may be non-refundable.</li>
              </ul>
              <p className="text-[11px] text-clay font-bold uppercase tracking-widest mt-2 leading-relaxed">
                Guests are advised to retain booking confirmation emails and payment receipts until the refund process is completed successfully.
              </p>
            </section>

            {/* Section 5 */}
            <section className="space-y-4">
              <h2 className="text-xl font-display font-normal text-ink flex items-center gap-3 border-b border-slate-100 pb-3">
                <span className="text-clay">5.</span> Third-Party Booking Platforms
              </h2>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                For reservations made through Online Travel Agencies (OTAs) or third-party platforms, including but not limited to travel portals and booking marketplaces, cancellation and refund processing may additionally be subject to the respective platform’s policies and timelines.
              </p>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                Guests are advised to review the cancellation terms displayed at the time of booking on such platforms.
              </p>
            </section>

            {/* Section 6 */}
            <section className="space-y-4">
              <h2 className="text-xl font-display font-normal text-ink flex items-center gap-3 border-b border-slate-100 pb-3">
                <span className="text-clay">6.</span> Early Check-Out & Unused Services
              </h2>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                No refund or adjustment will be provided for:
              </p>
              <ul className="space-y-2 text-xs font-bold text-slate-600 uppercase tracking-wider list-disc list-inside pl-4 leading-relaxed">
                <li>Early departures</li>
                <li>Unused room nights</li>
                <li>Unused hotel facilities or services</li>
                <li>Complimentary inclusions associated with the booking package</li>
              </ul>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                Once the guest has checked in, the reservation amount becomes fully non-refundable unless approved otherwise by the management under exceptional circumstances.
              </p>
            </section>

            {/* Section 7 */}
            <section className="space-y-4">
              <h2 className="text-xl font-display font-normal text-ink flex items-center gap-3 border-b border-slate-100 pb-3">
                <span className="text-clay">7.</span> Force Majeure & Exceptional Circumstances
              </h2>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                In situations beyond reasonable control, including but not limited to:
              </p>
              <ul className="space-y-2 text-xs font-bold text-slate-600 uppercase tracking-wider list-disc list-inside pl-4 leading-relaxed">
                <li>Natural disasters</li>
                <li>Government restrictions</li>
                <li>Public emergencies</li>
                <li>Transportation shutdowns</li>
                <li>Unforeseen operational issues</li>
              </ul>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                The management of Hotel Bhopal Inn by Ten On Ten Stays reserves the right to review cancellation requests individually and determine suitable resolutions at its sole discretion.
              </p>
              <p className="text-slate-400 text-xs font-bold uppercase tracking-wider italic leading-relaxed">
                Approval under such cases is not guaranteed and may vary depending on the situation.
              </p>
            </section>

            {/* Section 8 */}
            <section className="space-y-4">
              <h2 className="text-xl font-display font-normal text-ink flex items-center gap-3 border-b border-slate-100 pb-3">
                <span className="text-clay">8.</span> Fraudulent or Misuse Activities
              </h2>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                The hotel reserves the right to cancel any reservation without refund in cases involving:
              </p>
              <ul className="space-y-2 text-xs font-bold text-slate-600 uppercase tracking-wider list-disc list-inside pl-4 leading-relaxed">
                <li>Fraudulent payment activity</li>
                <li>Misrepresentation of guest information</li>
                <li>Unauthorized transactions</li>
                <li>Violation of hotel policies</li>
                <li>Suspicious or abusive booking behavior</li>
              </ul>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                Further legal or administrative action may also be taken where necessary.
              </p>
            </section>

            {/* Section 9 */}
            <section className="space-y-4">
              <h2 className="text-xl font-display font-normal text-ink flex items-center gap-3 border-b border-slate-100 pb-3">
                <span className="text-clay">9.</span> Policy Acceptance
              </h2>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                By proceeding with a reservation at Hotel Bhopal Inn by Ten On Ten Stays, guests confirm that they have read, understood, and accepted this Refund & Cancellation Policy in full.
              </p>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                The hotel reserves the right to update, modify, or revise this policy at any time without prior notice. Updated versions will be published through official communication channels and platforms.
              </p>
            </section>

            {/* Section 10 */}
            <section className="space-y-4">
              <h2 className="text-xl font-display font-normal text-ink flex items-center gap-3 border-b border-slate-100 pb-3">
                <span className="text-clay">10.</span> Contact Information
              </h2>
              <p className="text-slate-500 text-sm font-medium leading-relaxed">
                For any questions related to cancellations, refunds, booking amendments, or reservation assistance, guests may contact the support team of Hotel Bhopal Inn by Ten On Ten Stays through the official communication channels provided during booking:
              </p>
              
              <div className="bg-[#FDFBF7] border border-line p-6 rounded-sm space-y-3 mt-4">
                <div className="flex items-center gap-3">
                  <Globe className="text-clay" size={16} />
                  <span className="text-xs font-bold text-slate-700">WEBSITE:</span>
                  <a href="https://hotelbhopalinn.com/" target="_blank" rel="noopener noreferrer" className="text-xs font-mono font-bold text-clay hover:underline">
                    https://hotelbhopalinn.com/
                  </a>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="text-clay" size={16} />
                  <span className="text-xs font-bold text-slate-700">EMAIL:</span>
                  <a href="mailto:bhopalinn@gmail.com" className="text-xs font-bold text-slate-700 hover:text-clay">
                    bhopalinn@gmail.com
                  </a>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </SiteLayout>
  );
};

export default RefundPolicy;

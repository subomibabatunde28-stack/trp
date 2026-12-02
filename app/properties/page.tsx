
"use client";

import Link from "next/link";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";

const fallbackImage =
  "https://apartments.ng/oc-content/plugins/blog/img/blog/1452.webp";

const categories = [
  {
    value: "all",
    label: "All properties",
    image:
      "https://www.nairaland.com/attachments/16672187_20221209120855_jpeg8d7606d4a1b094685f7aa5be5501d661",
  },
  {
    value: "self-contained",
    label: "Self-contained",
    image:
      "https://apartments.ng/oc-content/plugins/blog/img/blog/1452.webp",
  },
  {
    value: "apartments",
    label: "Apartments",
    image:
      "https://images.nigeriapropertycentre.com/properties/images/thumbs/3115208/068d63bbee174e-mini-flat-mini-flats-for-rent-badore-ajah-lagos.jpg",
  },
  {
    value: "room",
    label: "Single rooms",
    image:
      "https://images.propertypro.ng/large/Ws2Fe-newly-built-a-room-self-contain-cuU4YtyhNG7IJmgVDwLu.jpeg",
  },
  {
    value: "duplex",
    label: "Duplexes",
    image:
      "https://images.nigeriapropertycentre.com/properties/images/thumbs/3185578/0690a777f5dd06-luxurious-4-bedroom-fully-detached-duplex-with-bq-and-swimming-pool-detached-duplexes-for-rent-sangotedo-ajah-lagos.jpg",
  },
  {
    value: "bungalow",
    label: "Bungalows",
    image:
      "https://www.nairaland.com/attachments/11584543_img20141028111517_jpegc1406a9be5a2e6197ed318450ee60287",
  },
  {
    value: "detached-house",
    label: "Detached houses",
    image:
      "https://www.nairaland.com/attachments/13179805_img20210222wa0045_jpegcad0ca2d68a00d7e0d22683f701486ed",
  },
  {
    value: "terraced-house",
    label: "Terraced houses",
    image:
      "https://cdn.sanity.io/images/4d9ic0uc/production/4edf6405b23050a4baf52421f2e9fe596ea826e5-1080x1080.webp",
  },
];

export default function PropertiesPage() {
  return (
    <>
      <Navbar />

      <main className="properties-page">
        <section className="properties-hero">
          <div className="properties-hero-content">
            <span className="properties-eyebrow">
              RENT WITH MORE CONFIDENCE
            </span>

            <h1>
              Find a place
              <br />
              <span>you can trust.</span>
            </h1>

            <p>
              Explore rental properties across Nigeria. Compare options,
              understand costs and make more informed rental decisions.
            </p>

            <a href="#property-categories" className="properties-hero-button">
              Explore properties
            </a>
          </div>
        </section>

        <section
          className="properties-search-section"
          id="property-categories"
        >
          <div className="properties-section-heading">
            <div>
              <span className="properties-eyebrow">PROPERTY SEARCH</span>
              <h2>Find your next home</h2>
              <p>
                Choose a property category to explore available rentals.
              </p>
            </div>
          </div>

          <div className="properties-category-section">
            <div className="properties-category-heading">
              <h3>Explore by property type</h3>
              <p>
                Select a category to view all approved properties in that
                category.
              </p>
            </div>

            <div className="properties-category-grid">
              {categories.map((category) => (
                <Link
                  href={`/properties/category/${category.value}`}
                  key={category.value}
                  className="properties-category-card"
                >
                  <div className="properties-category-image">
                    <img
                      src={category.image}
                      alt={`${category.label} in Nigeria`}
                      loading="lazy"
                      onError={(event) => {
                        const image = event.currentTarget;

                        if (image.src !== fallbackImage) {
                          image.src = fallbackImage;
                        }
                      }}
                    />
                  </div>

                  <span>{category.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="properties-trust-section">
          <div>
            <span className="properties-eyebrow">THE TRP DIFFERENCE</span>
            <h2>Finding a home should come with peace of mind.</h2>
            <p>
              TRP is being designed to make rental transactions more
              transparent through property checks, clear costs and a
              protected handover process.
            </p>
          </div>

          <Link href="/how-it-works" className="properties-trust-button">
            Discover how TRP works
          </Link>
        </section>
      </main>

      <Footer />
    </>
  );
}
